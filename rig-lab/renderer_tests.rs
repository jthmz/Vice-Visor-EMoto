use super::*;
use crate::ride::{Part, Parts};
use std::f32::consts::FRAC_PI_2;

const DONOR: Donor = Donor { model: 81, entity: 16, generation: 1 };
const MESHES: [u32; 4] = [1, 2, 3, 4];
const FIT: [f32; 16] = [
    1.2,0.,0.,0., 0.,1.2,0.,0., 0.,0.,1.2,0., 0.,0.1,-0.25,1.,
];

fn rig() -> Rig {
    let part = |pivot, radius| Part { pivot, radius, grounded_offset: [0.; 3] };
    Rig {
        schema: 1,
        steering_axis: [0., 0.8, -0.6],
        parts: Parts {
            frame: part([0.; 3], None),
            steering: part([0., 0.8, 0.35], None),
            front: part([0., 0.3, 0.65], Some(0.3)),
            rear: part([0., 0.35, -0.65], Some(0.35)),
        },
    }
}

fn asset() -> Asset<u32> {
    Asset::from_trusted_handles(DONOR.model, rig(), FIT, ImportOrigin::Pivot, MESHES).unwrap()
}

fn sample(donor: Donor, sequence: u64) -> Sample {
    Sample {
        frame: Frame { donor, sequence },
        donor_pose: Placement { origin: [10., 0., 3.], ..IDENTITY },
        steering_rad: 0.,
        wheels: Wheels::Travel {
            front_m: 1.2 * 0.3 * FRAC_PI_2,
            rear_m: -1.2 * 0.35 * FRAC_PI_2,
        },
    }
}

fn draw(bike: &mut Bike<'_, u32>, s: Sample) -> [[f32; 16]; 4] {
    let mut slot = Slot::new(s.frame);
    assert_eq!(bike.submit(s.frame, Some(s), &mut slot), Outcome::Replaced);
    let parts = slot.finish(s.frame, |_| true).unwrap();
    assert_eq!(parts.map(|p| p.mesh), MESHES);
    assert_eq!(parts.map(|p| p.role), ORDER);
    parts.map(|p| p.model_to_world)
}

fn near(a: f32, b: f32) {
    assert!((a - b).abs() < 1e-5, "{a} != {b}");
}

#[test]
fn donor_origin_scale_roll_and_steering_reach_the_draw_list() {
    let a = asset();
    let mut bike = a.bind(DONOR).unwrap();
    let [frame, fork, front, rear] = draw(&mut bike, sample(DONOR, 1));
    near(frame[12], 10.);
    near(frame[13], 0.1);
    near(frame[14], 2.75);
    near(frame[0], 1.2);
    near(fork[13], 0.1 + 0.8 * 1.2);
    near(front[14], 2.75 + 0.65 * 1.2);
    near(rear[14], 2.75 - 0.65 * 1.2);
    near(front[6], 1.2);
    near(rear[6], -1.2);

    let mut s = sample(DONOR, 2);
    s.steering_rad = 0.35;
    s.wheels = Wheels::Reset;
    let [frame2, fork2, front2, rear2] = draw(&mut bike, s);
    assert_eq!(frame2, frame);
    near(front2[0], fork2[0]);
    assert_ne!(front2[12], front[12]);
    near(rear2[14], rear[14]);
    near(rear2[5], 1.2);
}

#[test]
fn wrong_model_identity_handle_reuse_or_missing_data_leave_the_original() {
    let a = asset();
    for bad in [Donor { model: 0, ..DONOR }, Donor { model: 82, ..DONOR },
                Donor { entity: 0, ..DONOR }, Donor { generation: 0, ..DONOR }] {
        assert!(a.bind(bad).is_none());
    }
    let mut bike = a.bind(DONOR).unwrap();
    let s = sample(DONOR, 1);
    let recycled = sample(Donor { generation: 2, ..DONOR }, 1);
    let mut slot = Slot::new(s.frame);
    assert_eq!(bike.submit(recycled.frame, Some(recycled), &mut slot),
               Outcome::Original(Failure::WrongDonor));
    assert_eq!(bike.submit(s.frame, Some(recycled), &mut slot),
               Outcome::Original(Failure::NoCurrentSample));
    assert!(slot.finish(s.frame, |_| true).is_none());
    let s = sample(DONOR, 2);
    let mut slot = Slot::new(s.frame);
    assert_eq!(bike.submit(s.frame, None, &mut slot), Outcome::Original(Failure::NoCurrentSample));
    assert!(slot.finish(s.frame, |_| true).is_none());
}

#[test]
fn same_model_has_independent_phase_and_duplicate_calls_never_spin_twice() {
    let a = asset();
    let other = Donor { entity: 17, ..DONOR };
    let mut bike = a.bind(DONOR).unwrap();
    let mut second = a.bind(other).unwrap();
    let s = sample(DONOR, 2);
    let mut slot = Slot::new(s.frame);
    assert_eq!(bike.submit(s.frame, Some(s), &mut slot), Outcome::Replaced);
    assert_eq!(bike.submit(s.frame, Some(s), &mut slot), Outcome::Duplicate);
    let old = sample(DONOR, 1);
    assert_eq!(bike.submit(old.frame, Some(old), &mut slot), Outcome::Original(Failure::StaleFrame));
    near(draw(&mut second, sample(other, 2))[2][6], 1.2);
    near(draw(&mut bike, sample(DONOR, 3))[2][5], -1.2);
    // Losing just the rear mesh or recycling the handle cancels the whole draw.
    assert!(slot.finish(s.frame, |m| *m != 4).is_none());
    let mut slot = Slot::new(s.frame);
    let s = sample(DONOR, 4);
    assert_eq!(bike.submit(s.frame, Some(s), &mut slot), Outcome::Original(Failure::Stage(Role::Frame)));
    let mut slot = Slot::new(s.frame);
    let mut fresh = a.bind(DONOR).unwrap();
    assert_eq!(fresh.submit(s.frame, Some(s), &mut slot), Outcome::Replaced);
    assert!(slot.finish(Frame { donor: other, ..s.frame }, |_| true).is_none());
}

#[test]
fn invalid_calibration_meshes_and_telemetry_fail_closed() {
    let load = |r, fit, ids| Asset::from_trusted_handles(81, r, fit, ImportOrigin::Pivot, ids);
    assert!(load(rig(), FIT, [1, 2, 2, 4]).is_none());
    let mut m = FIT;
    m[0] = -1.2;
    assert!(load(rig(), m, MESHES).is_none());
    let mut bad = rig();
    bad.parts.steering.grounded_offset[2] = f32::INFINITY;
    assert!(load(bad, FIT, MESHES).is_none());
    let a = asset();
    let mut bike = a.bind(DONOR).unwrap();
    let s = Sample { steering_rad: f32::NAN, ..sample(DONOR, 1) };
    let mut slot = Slot::new(s.frame);
    assert_eq!(bike.submit(s.frame, Some(s), &mut slot), Outcome::Original(Failure::InvalidPose));
    assert!(slot.finish(s.frame, |_| true).is_none());
    near(draw(&mut bike, sample(DONOR, 2))[2][6], 1.2);
}

#[test]
fn no_partial_substitution_on_stage_or_commit_failure() {
    use std::{cell::Cell, rc::Rc};
    struct Reservation(Rc<Cell<u32>>);
    impl Drop for Reservation {
        fn drop(&mut self) { self.0.set(self.0.get() - 1); }
    }
    struct Target { fail: Option<Role>, active: Rc<Cell<u32>>, attempted: bool }
    impl Renderer<u32> for Target {
        type Pending = Reservation;
        fn stage(&mut self, _: Frame, role: Role, _: &u32, _: Placement) -> Option<Reservation> {
            if self.fail == Some(role) { return None; }
            self.active.set(self.active.get() + 1);
            Some(Reservation(self.active.clone()))
        }
        fn replace(&mut self, _: Frame, _: [Reservation; 4]) -> bool {
            self.attempted = true;
            false
        }
    }
    let a = asset();
    for fail in ORDER.map(Some).into_iter().chain([None]) {
        let mut target = Target { fail, active: Rc::new(Cell::new(0)), attempted: false };
        let mut bike = a.bind(DONOR).unwrap();
        let s = sample(DONOR, 1);
        let expected = fail.map(Failure::Stage).unwrap_or(Failure::Commit);
        assert_eq!(bike.submit(s.frame, Some(s), &mut target), Outcome::Original(expected));
        assert_eq!(target.attempted, fail.is_none());
        assert_eq!(target.active.get(), 0);
        near(draw(&mut bike, sample(DONOR, 2))[2][5], -1.2);
    }
}
