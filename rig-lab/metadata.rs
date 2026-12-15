//! One-time verification and upload for split-bike.cjs + fit-axles.cjs.
//! Byte slices are provided by the host. No file paths are followed here.
use super::{validate, Asset, ImportOrigin, Role, ORDER};
use crate::ride::{Part, Parts, Rig};
use serde::Deserialize;
use sha2::{Digest, Sha256};

/// Values from the host's independently approved profile, never from the asset.
#[derive(Clone, Copy)]
pub struct Approval<'a> {
    pub donor_model: u64,
    pub donor_export_sha256: &'a str,
    pub rig_sha256: &'a str,
    pub fit_sha256: &'a str,
}

pub struct Files<'a> {
    pub rig: &'a [u8],
    pub fit: &'a [u8],
    /// frame.glb, steering.glb, front.glb and rear.glb in this order.
    pub meshes: [&'a [u8]; 4],
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Error {
    Approval,
    Manifest,
    Calibration,
    Mesh(Role),
    Upload(Role),
    DuplicateHandle,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    schema: u32,
    units: String,
    forward: String,
    right: String,
    up: String,
    steering_axis: [f32; 3],
    axles_sha256: String,
    source_sha256: String,
    parts: Entries,
}

#[derive(Deserialize)]
struct Entries {
    frame: Entry,
    steering: Entry,
    front: Entry,
    rear: Entry,
}

#[derive(Deserialize)]
struct Entry {
    file: String,
    sha256: String,
    #[serde(flatten)]
    part: Part,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Fit {
    source_sha256: String,
    donor_sha256: String,
    source_world_to_donor_world: [f32; 16],
    wheels: Hubs,
}

#[derive(Deserialize)]
struct Hubs {
    front: Hub,
    rear: Hub,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Hub {
    source_center: [f32; 3],
    donor_center: [f32; 3],
}

fn hash(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn digest(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
}

// Windows PowerShell Out-File may emit a UTF-8 BOM. Hash the original bytes.
fn json<T: serde::de::DeserializeOwned>(bytes: &[u8]) -> Option<T> {
    serde_json::from_slice(bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes)).ok()
}

fn aligned(a: [f32; 3], b: [f32; 3]) -> bool {
    a.iter().zip(b).all(|(x, y)| (*x-y).abs() <= 0.0001)
}

fn glb_header(b: &[u8]) -> bool {
    (32..=64 * 1024 * 1024).contains(&b.len())
        && b.len() % 4 == 0
        && &b[..8] == b"glTF\x02\0\0\0"
        && b[8..12] == (b.len() as u32).to_le_bytes()
        && &b[16..20] == b"JSON"
}

/// Verify all inputs before the first upload. The uploader decodes the actual
/// GLB without external resources. Return an owning handle whose Drop releases
/// its resources if any later upload fails.
pub fn load<M: Eq>(
    approval: Approval<'_>,
    files: Files<'_>,
    origin: ImportOrigin,
    mut upload: impl FnMut(Role, &[u8]) -> Option<M>,
) -> Result<Asset<M>, Error> {
    if approval.donor_model == 0 || !digest(approval.donor_export_sha256)
        || files.rig.len() > 256 * 1024 || files.fit.len() > 1024 * 1024
        || hash(files.rig) != approval.rig_sha256 || hash(files.fit) != approval.fit_sha256
    {
        return Err(Error::Approval);
    }
    let m: Manifest = json(files.rig).ok_or(Error::Manifest)?;
    if m.schema != 1 || m.units != "m" || m.right != "-X" || m.up != "+Y"
        || m.forward != "+Z" || !digest(&m.source_sha256) || !digest(&m.axles_sha256)
    {
        return Err(Error::Manifest);
    }
    let fit: Fit = json(files.fit).ok_or(Error::Calibration)?;
    if fit.donor_sha256 != approval.donor_export_sha256 || fit.source_sha256 != m.axles_sha256
        || fit.donor_sha256 == m.axles_sha256 || fit.donor_sha256 == m.source_sha256
    {
        return Err(Error::Calibration);
    }
    let Entries { frame, steering, front, rear } = m.parts;
    let rig = Rig {
        schema: m.schema,
        steering_axis: m.steering_axis,
        parts: Parts { frame: frame.part, steering: steering.part, front: front.part, rear: rear.part },
    };
    let matrix = fit.source_world_to_donor_world;
    let base = validate(&rig, matrix).ok_or(Error::Calibration)?;
    for (entry, hub) in [(&front, fit.wheels.front), (&rear, fit.wheels.rear)] {
        let pivot = entry.part.pivot;
        if !aligned(pivot, hub.source_center) || !aligned(base.point(pivot), hub.donor_center) {
            return Err(Error::Calibration);
        }
    }
    let names = ["frame.glb", "steering.glb", "front.glb", "rear.glb"];
    for (i, entry) in [frame, steering, front, rear].iter().enumerate() {
        let bytes = files.meshes[i];
        if entry.file != names[i] || !glb_header(bytes) || hash(bytes) != entry.sha256 {
            return Err(Error::Mesh(ORDER[i]));
        }
    }
    let mut one = |i: usize| upload(ORDER[i], files.meshes[i]).ok_or(Error::Upload(ORDER[i]));
    let meshes = [one(0)?, one(1)?, one(2)?, one(3)?];
    Asset::from_trusted_handles(approval.donor_model, rig, matrix, origin, meshes)
        .ok_or(Error::DuplicateHandle)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    #[derive(Deserialize)]
    struct Fixture {
        rig: Vec<u8>,
        fit: Vec<u8>,
        meshes: [Vec<u8>; 4],
    }

    impl Fixture {
        fn files(&self) -> Files<'_> {
            let [a, b, c, d] = &self.meshes;
            Files { rig: &self.rig, fit: &self.fit, meshes: [a, b, c, d] }
        }
    }

    #[test]
    fn verified_js_output_reaches_upload_and_corrupt_or_mixed_files_do_not() {
        let output = Command::new("node")
            .args(["test-split.cjs", "--fixture"])
            .current_dir(env!("CARGO_MANIFEST_DIR"))
            .output()
            .expect("Node 18+ is required for the synthetic exporter fixture");
        assert!(output.status.success(), "{}", String::from_utf8_lossy(&output.stderr));
        let fixture: Fixture = json(&output.stdout).unwrap();
        let fit: Fit = json(&fixture.fit).unwrap();
        let rig_hash = hash(&fixture.rig);
        let fit_hash = hash(&fixture.fit);
        let pins = Approval { donor_model: 81, donor_export_sha256: &fit.donor_sha256,
                              rig_sha256: &rig_hash, fit_sha256: &fit_hash };
        let origin = ImportOrigin::Pivot;
        let mut uploaded = Vec::new();
        let loaded = load(pins, fixture.files(), origin, |role, bytes| {
            uploaded.push(role);
            assert_eq!(bytes, fixture.meshes[uploaded.len() - 1].as_slice());
            Some(role)
        }).unwrap();
        assert_eq!(uploaded.as_slice(), &ORDER);
        assert_eq!(loaded.model, pins.donor_model);
        assert!((loaded.fit[0] - 1.2).abs() < 1e-6);

        let never = |_, _: &[u8]| -> Option<u32> { panic!("premature resource upload") };
        let mut swapped = fixture.files();
        swapped.meshes.swap(2, 3);
        assert_eq!(load(pins, swapped, origin, never).err(), Some(Error::Mesh(Role::Front)));
        let wrong = Approval { donor_export_sha256: &rig_hash, ..pins };
        assert_eq!(load(wrong, fixture.files(), origin, never).err(), Some(Error::Calibration));
        let wrong = Approval { donor_model: 0, ..pins };
        assert_eq!(load(wrong, fixture.files(), origin, never).err(), Some(Error::Approval));

        let mut altered: serde_json::Value = json(&fixture.fit).unwrap();
        altered["wheels"]["front"]["donorCenter"][0] = 0.75.into();
        let bytes = serde_json::to_vec(&altered).unwrap();
        let files = || Files { fit: &bytes, ..fixture.files() };
        assert_eq!(load(pins, files(), origin, never).err(), Some(Error::Approval));
        let altered_hash = hash(&bytes);
        let wrong = Approval { fit_sha256: &altered_hash, ..pins };
        assert_eq!(load(wrong, files(), origin, never).err(), Some(Error::Calibration));

        use std::rc::Rc;
        let resources = ORDER.map(Rc::new);
        let partial = load(pins, fixture.files(), origin, |role, _| {
            let i = ORDER.iter().position(|r| *r == role).unwrap();
            (role != Role::Rear).then(|| resources[i].clone())
        });
        assert_eq!(partial.err(), Some(Error::Upload(Role::Rear)));
        assert!(resources.iter().all(|r| Rc::strong_count(r) == 1));
        assert_eq!(load(pins, fixture.files(), origin, |_, _| Some(1)).err(),
                   Some(Error::DuplicateHandle));
    }
}
