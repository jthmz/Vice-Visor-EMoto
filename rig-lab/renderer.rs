//! Hardware-independent bridge. A host owns its draw list, resource lifetime,
//! donor telemetry and permission to substitute a bike for a single frame.
#![forbid(unsafe_code)]

pub mod ride;
#[cfg(feature = "serde")]
pub mod metadata;
#[cfg(test)]
mod renderer_tests;

use ride::{ImportOrigin, Placement, Rig, Roll};

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Role {
    Frame,
    Steering,
    Front,
    Rear,
}

pub const ORDER: [Role; 4] = [Role::Frame, Role::Steering, Role::Front, Role::Rear];

/// A model ID alone must never select every copy of that motorcycle.
/// The host issues a fresh nonzero generation on every approved spawn.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Donor {
    pub model: u64,
    pub entity: u64,
    pub generation: u64,
}

/// Sequence numbers must increase for the lifetime of a binding.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Frame {
    pub donor: Donor,
    pub sequence: u64,
}

#[derive(Clone, Copy)]
pub enum Wheels {
    /// Absolute phases in radians. Prefer these during wheel slip or jumps.
    Angles(Roll),
    /// Signed rolling distance during ONE simulation step in world metres.
    Travel { front_m: f32, rear_m: f32 },
    /// Explicit discontinuity, e.g. a teleport or a freshly loaded scene.
    Reset,
}

#[derive(Clone, Copy)]
pub struct Sample {
    pub frame: Frame,
    /// World pose at the donor export's origin, before applying the fit.
    pub donor_pose: Placement,
    pub steering_rad: f32,
    pub wheels: Wheels,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Failure {
    WrongDonor,
    NoCurrentSample,
    StaleFrame,
    InvalidPose,
    Stage(Role),
    Commit,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Outcome {
    /// Draw the original for this frame, including all of its parts.
    Original(Failure),
    /// All four parts have been accepted as a single frame-local substitute.
    Replaced,
    /// The same donor and sequence was already processed. Reuse the decision.
    Duplicate,
}

/// Stage must only build private commands. Dropping one must release anything
/// reserved and leave both the scene and the donor unchanged. Replace must
/// recheck the live identity, then atomically queue all four or return false
/// with no effects. Never set persistent visibility in either method.
pub trait Renderer<M> {
    type Pending;
    fn stage(&mut self, frame: Frame, role: Role, mesh: &M, pose: Placement)
        -> Option<Self::Pending>;
    fn replace(&mut self, frame: Frame, parts: [Self::Pending; 4]) -> bool;
}

/// Ready for a renderer that consumes column-major matrices and mesh IDs.
#[derive(Clone, Copy, Debug)]
pub struct Instance<M> {
    pub role: Role,
    pub mesh: M,
    pub model_to_world: [f32; 16],
}

/// A single draw-list slot. Use a fresh one for each donor each frame.
/// The original remains the default if any resource becomes unavailable.
pub struct Slot<M> {
    frame: Frame,
    parts: Option<[Instance<M>; 4]>,
}

impl<M> Slot<M> {
    pub fn new(frame: Frame) -> Self {
        Self { frame, parts: None }
    }

    /// Recheck the entity and resource residency immediately before drawing.
    /// None means the caller must use the original donor draw.
    pub fn finish(
        self, live: Frame, mut resident: impl FnMut(&M) -> bool,
    ) -> Option<[Instance<M>; 4]> {
        let parts = self.parts?;
        if self.frame != live || !parts.iter().all(|p| resident(&p.mesh)) {
            return None;
        }
        Some(parts)
    }
}

impl<M: Copy> Renderer<M> for Slot<M> {
    type Pending = Instance<M>;
    fn stage(&mut self, frame: Frame, role: Role, mesh: &M, pose: Placement)
        -> Option<Self::Pending>
    {
        (frame == self.frame && self.parts.is_none()).then(|| Instance {
            role, mesh: *mesh, model_to_world: pose.column_major(),
        })
    }
    fn replace(&mut self, frame: Frame, parts: [Self::Pending; 4]) -> bool {
        if frame != self.frame || self.parts.is_some() {
            return false;
        }
        self.parts = Some(parts);
        true
    }
}

const IDENTITY: Placement = Placement {
    origin: [0.; 3],
    right: [-1., 0., 0.],
    forward: [0., 0., 1.],
    up: [0., 1., 0.],
    scale: 1.,
};

/// One approved rig and donor calibration can serve multiple separate spawns.
pub struct Asset<M> {
    model: u64,
    rig: Rig,
    fit: [f32; 16],
    origin: ImportOrigin,
    meshes: [M; 4],
}

impl<M> Asset<M> {
    /// For hosts that already verified and uploaded their own geometry.
    /// For split-bike output, prefer metadata::load to verify the files first.
    pub fn from_trusted_handles(
        model: u64,
        rig: Rig,
        fit: [f32; 16],
        origin: ImportOrigin,
        meshes: [M; 4],
    ) -> Option<Self>
    where
        M: Eq,
    {
        if model == 0 || meshes.iter().enumerate().any(|(i, m)| meshes[..i].contains(m)) {
            return None;
        }
        validate(&rig, fit)?;
        Some(Self { model, rig, fit, origin, meshes })
    }

    /// Call only for a specific spawn requested by the owner.
    pub fn bind(&self, donor: Donor) -> Option<Bike<'_, M>> {
        if donor.model != self.model || donor.entity == 0 || donor.generation == 0 {
            return None;
        }
        Some(Bike { asset: self, donor, last: None, roll: Roll::default() })
    }
}

fn validate(rig: &Rig, fit: [f32; 16]) -> Option<Placement> {
    let calibrated = IDENTITY.calibrated(fit)?;
    let p = rig.parts;
    if p.frame.pivot != [0.; 3] || p.front.pivot[2] <= p.rear.pivot[2] + 0.5
        || (p.front.pivot[0] - p.rear.pivot[0]).abs() > 0.002
        || rig.steering_axis[1] <= 0.
    {
        return None;
    }
    for wheel in [p.front, p.rear] {
        if (wheel.pivot[1] - wheel.radius?).abs() > 0.001 {
            return None;
        }
    }
    rig.advance(Roll::default(), 0., 0., calibrated.scale)?;
    for origin in [ImportOrigin::Pivot, ImportOrigin::CenteredAndGrounded] {
        rig.pose(calibrated, 0., Roll::default(), origin)?;
    }
    Some(calibrated)
}

/// Each active donor has a separate wheel phase. Drop it on despawn.
pub struct Bike<'a, M> {
    asset: &'a Asset<M>,
    donor: Donor,
    last: Option<u64>,
    roll: Roll,
}

impl<M> Bike<'_, M> {
    /// Run once per bike when composing the frame, before the original draw.
    /// Keep rendering the original unless the renderer accepts the entire set.
    pub fn submit<R: Renderer<M>>(
        &mut self, current: Frame, sample: Option<Sample>, renderer: &mut R,
    ) -> Outcome {
        if current.donor != self.donor {
            return Outcome::Original(Failure::WrongDonor);
        }
        if let Some(last) = self.last {
            if current.sequence == last {
                return Outcome::Duplicate;
            }
            if current.sequence < last {
                return Outcome::Original(Failure::StaleFrame);
            }
        }
        self.last = Some(current.sequence);
        let Some(s) = sample.filter(|s| s.frame == current) else {
            return Outcome::Original(Failure::NoCurrentSample);
        };
        let Some(poses) = self.solve(s) else {
            return Outcome::Original(Failure::InvalidPose);
        };
        // Advance the simulated phase once even when the GPU misses this frame.
        // The renderer only sees placements after ALL four have been validated.
        let mut stage = |i: usize| renderer
            .stage(current, ORDER[i], &self.asset.meshes[i], poses[i])
            .ok_or(Failure::Stage(ORDER[i]));
        let mut prepare = || -> Result<_, Failure> {
            Ok([stage(0)?, stage(1)?, stage(2)?, stage(3)?])
        };
        let parts = match prepare() {
            Ok(parts) => parts,
            Err(reason) => return Outcome::Original(reason),
        };
        if renderer.replace(current, parts) {
            Outcome::Replaced
        } else {
            Outcome::Original(Failure::Commit)
        }
    }

    fn solve(&mut self, s: Sample) -> Option<[Placement; 4]> {
        let a = self.asset;
        let base = s.donor_pose.calibrated(a.fit)?;
        let next = match s.wheels {
            Wheels::Angles(roll) => roll,
            Wheels::Reset => Roll::default(),
            Wheels::Travel { front_m, rear_m } =>
                a.rig.advance(self.roll, front_m, rear_m, base.scale)?,
        };
        let poses = a.rig.pose(base, s.steering_rad, next, a.origin)?;
        self.roll = next;
        Some(poses)
    }
}
