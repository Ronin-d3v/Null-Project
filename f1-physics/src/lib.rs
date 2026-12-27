use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

pub const MAX_SPEED: f32 = 100.0;
pub const ACCELERATION: f32 = 12.0;
pub const BRAKING: f32 = 25.0;
pub const STEERING_SPEED: f32 = 2.0;

const DRAG: f32 = 0.015;
const ROLLING_RESISTANCE: f32 = 0.35;
const LATERAL_GRIP: f32 = 8.0;
const COLLISION_RESTITUTION: f32 = 0.25;
const COLLISION_FRICTION: f32 = 0.82;

#[derive(Serialize, Deserialize)]
pub struct CarState {
    pub speed: f32,
    pub steering: f32,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub rotation: f32,
    pub velocity_x: f32,
    pub velocity_z: f32,
}

impl Default for CarState {
    fn default() -> Self {
        CarState {
            speed: 0.0,
            steering: 0.0,
            x: 0.0,
            y: 0.2,
            z: 0.0,
            rotation: 0.0,
            velocity_x: 0.0,
            velocity_z: 0.0,
        }
    }
}

#[wasm_bindgen]
pub struct CarPhysics {
    state: CarState,
}

#[wasm_bindgen]
impl CarPhysics {
    #[wasm_bindgen(constructor)]
    pub fn new() -> CarPhysics {
        CarPhysics {
            state: CarState::default(),
        }
    }

    pub fn accelerate(&mut self, delta: f32) {
        let delta = delta.max(0.0);
        let (forward_x, forward_z) = self.forward();
        let speed = self.state.speed.max(0.0);
        let power = (1.0 - (speed / MAX_SPEED) * 0.65).max(0.25);
        self.state.velocity_x += forward_x * ACCELERATION * power * delta;
        self.state.velocity_z += forward_z * ACCELERATION * power * delta;
        self.clamp_velocity();
    }

    pub fn brake(&mut self, delta: f32) {
        let delta = delta.max(0.0);
        let current_speed = self.state.speed;
        if current_speed.abs() > 0.01 {
            let target_speed = if current_speed > 0.0 {
                (current_speed - BRAKING * delta).max(0.0)
            } else {
                (current_speed + BRAKING * delta).min(0.0)
            };
            let ratio = target_speed / current_speed;
            self.state.velocity_x *= ratio;
            self.state.velocity_z *= ratio;
        } else {
            let factor = (1.0 - 8.0 * delta).max(0.0);
            self.state.velocity_x *= factor;
            self.state.velocity_z *= factor;
        }
        self.sync_speed();
    }

    pub fn steer_left(&mut self, delta: f32) {
        self.state.steering = (self.state.steering + STEERING_SPEED * delta.max(0.0)).min(1.0);
    }

    pub fn steer_right(&mut self, delta: f32) {
        self.state.steering = (self.state.steering - STEERING_SPEED * delta.max(0.0)).max(-1.0);
    }

    pub fn center_steering(&mut self, _delta: f32) {
        self.state.steering *= 0.95;
    }

    pub fn update(&mut self, delta: f32) {
        let delta = delta.clamp(0.0, 0.05);
        let (forward_x, forward_z) = self.forward();
        let (right_x, right_z) = self.right();
        let mut longitudinal = self.state.velocity_x * forward_x + self.state.velocity_z * forward_z;
        let mut lateral = self.state.velocity_x * right_x + self.state.velocity_z * right_z;
        let speed = longitudinal.abs();

        longitudinal -= longitudinal * DRAG * delta;
        let rolling = ROLLING_RESISTANCE * delta;
        if longitudinal > 0.0 {
            longitudinal = (longitudinal - rolling).max(0.0);
        } else if longitudinal < 0.0 {
            longitudinal = (longitudinal + rolling).min(0.0);
        }

        let grip = LATERAL_GRIP + speed * 0.04;
        lateral *= (-grip * delta).exp();
        let steering_authority = (speed / 12.0).min(1.0);
        let direction = if longitudinal < 0.0 { -1.0 } else { 1.0 };
        self.state.rotation += self.state.steering * STEERING_SPEED * delta
            * steering_authority * direction;

        longitudinal = longitudinal.clamp(-MAX_SPEED * 0.25, MAX_SPEED);
        let (new_forward_x, new_forward_z) = self.forward();
        let (new_right_x, new_right_z) = self.right();
        self.state.velocity_x = new_forward_x * longitudinal + new_right_x * lateral;
        self.state.velocity_z = new_forward_z * longitudinal + new_right_z * lateral;
        self.state.x += self.state.velocity_x * delta;
        self.state.z += self.state.velocity_z * delta;
        self.sync_speed();
    }

    pub fn get_state(&self) -> String {
        serde_json::to_string(&self.state).unwrap_or_default()
    }

    pub fn get_speed(&self) -> f32 {
        self.state.speed
    }

    pub fn get_steering(&self) -> f32 {
        self.state.steering
    }

    pub fn get_position(&self) -> Vec<f32> {
        vec![self.state.x, self.state.y, self.state.z]
    }

    pub fn get_rotation(&self) -> f32 {
        self.state.rotation
    }

    pub fn get_velocity(&self) -> Vec<f32> {
        vec![self.state.velocity_x, self.state.velocity_z]
    }

    #[wasm_bindgen]
    pub fn set_pose(&mut self, x: f32, y: f32, z: f32, rotation: f32) {
        self.state.x = x;
        self.state.y = y;
        self.state.z = z;
        self.state.rotation = rotation;
        self.state.velocity_x = 0.0;
        self.state.velocity_z = 0.0;
        self.state.speed = 0.0;
    }

    #[wasm_bindgen]
    pub fn set_velocity(&mut self, x: f32, z: f32) {
        self.state.velocity_x = x;
        self.state.velocity_z = z;
        self.sync_speed();
    }

    #[wasm_bindgen]
    pub fn collide(&mut self, x: f32, y: f32, z: f32, rotation: f32) {
        let speed = self.state.speed;
        let steering = self.state.steering;
        self.set_pose(x, y, z, rotation);
        let (forward_x, forward_z) = self.forward();
        self.state.velocity_x = forward_x * speed * -0.2;
        self.state.velocity_z = forward_z * speed * -0.2;
        self.state.speed = speed * -0.2;
        self.state.steering = steering * 0.5;
    }

    #[wasm_bindgen]
    pub fn collide_with_normal(&mut self, normal_x: f32, normal_z: f32, penetration: f32) {
        let length = (normal_x * normal_x + normal_z * normal_z).sqrt();
        if length < 0.0001 {
            return;
        }
        let normal_x = normal_x / length;
        let normal_z = normal_z / length;
        let penetration = penetration.max(0.0);
        self.state.x += normal_x * penetration;
        self.state.z += normal_z * penetration;

        let normal_speed = self.state.velocity_x * normal_x + self.state.velocity_z * normal_z;
        if normal_speed < 0.0 {
            let impulse = -(1.0 + COLLISION_RESTITUTION) * normal_speed;
            self.state.velocity_x += impulse * normal_x;
            self.state.velocity_z += impulse * normal_z;
            self.state.velocity_x *= COLLISION_FRICTION;
            self.state.velocity_z *= COLLISION_FRICTION;
        }
        self.sync_speed();
    }

    pub fn reset(&mut self) {
        self.state = CarState::default();
    }
}

impl CarPhysics {
    fn forward(&self) -> (f32, f32) {
        (-self.state.rotation.sin(), -self.state.rotation.cos())
    }

    fn right(&self) -> (f32, f32) {
        (self.state.rotation.cos(), -self.state.rotation.sin())
    }

    fn sync_speed(&mut self) {
        let (forward_x, forward_z) = self.forward();
        self.state.speed = self.state.velocity_x * forward_x + self.state.velocity_z * forward_z;
    }

    fn clamp_velocity(&mut self) {
        let (forward_x, forward_z) = self.forward();
        let (right_x, right_z) = self.right();
        let longitudinal = (self.state.velocity_x * forward_x + self.state.velocity_z * forward_z)
            .clamp(-MAX_SPEED * 0.25, MAX_SPEED);
        let lateral = self.state.velocity_x * right_x + self.state.velocity_z * right_z;
        self.state.velocity_x = forward_x * longitudinal + right_x * lateral;
        self.state.velocity_z = forward_z * longitudinal + right_z * lateral;
        self.sync_speed();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_acceleration() {
        let mut car = CarPhysics::new();
        for _ in 0..60 {
            car.accelerate(0.016);
        }
        assert!(car.get_speed() > 0.0);
        assert!(car.get_speed() <= MAX_SPEED);
    }

    #[test]
    fn test_braking() {
        let mut car = CarPhysics::new();
        car.set_velocity(0.0, -50.0);
        for _ in 0..60 {
            car.brake(0.016);
        }
        assert!(car.get_speed() < 50.0);
        assert!(car.get_speed() >= 0.0);
    }

    #[test]
    fn test_max_speed_limit() {
        let mut car = CarPhysics::new();
        car.set_velocity(0.0, -MAX_SPEED * 2.0);
        car.accelerate(0.016);
        assert_eq!(car.get_speed(), MAX_SPEED);
    }

    #[test]
    fn test_min_speed_limit() {
        let mut car = CarPhysics::new();
        car.set_velocity(0.0, -10.0);
        for _ in 0..300 {
            car.brake(0.016);
        }
        assert!(car.get_speed().abs() < 0.0001);
    }

    #[test]
    fn test_steering_left() {
        let mut car = CarPhysics::new();
        for _ in 0..60 {
            car.steer_left(0.016);
        }
        assert!(car.get_steering() > 0.0);
        assert!(car.get_steering() <= 1.0);
    }

    #[test]
    fn test_steering_right() {
        let mut car = CarPhysics::new();
        for _ in 0..60 {
            car.steer_right(0.016);
        }
        assert!(car.get_steering() < 0.0);
        assert!(car.get_steering() >= -1.0);
    }

    #[test]
    fn test_steering_limits() {
        let mut car = CarPhysics::new();
        for _ in 0..300 {
            car.steer_left(0.016);
        }
        assert_eq!(car.get_steering(), 1.0);
        for _ in 0..600 {
            car.steer_right(0.016);
        }
        assert_eq!(car.get_steering(), -1.0);
    }

    #[test]
    fn test_reset() {
        let mut car = CarPhysics::new();
        car.accelerate(0.016);
        car.steer_left(0.016);
        car.reset();
        assert_eq!(car.get_speed(), 0.0);
        assert_eq!(car.get_steering(), 0.0);
        assert_eq!(car.get_velocity(), vec![0.0, 0.0]);
    }

    #[test]
    fn test_set_pose() {
        let mut car = CarPhysics::new();
        let rotation = -std::f32::consts::FRAC_PI_2;
        car.set_pose(-16.0, 0.2, 12.0, rotation);
        assert_eq!(car.get_position(), vec![-16.0, 0.2, 12.0]);
        assert_eq!(car.get_rotation(), rotation);
    }

    #[test]
    fn test_update_moves_with_inertia() {
        let mut car = CarPhysics::new();
        car.set_velocity(0.0, -20.0);
        car.update(0.05);
        assert!(car.get_position()[2] < 0.0);
        assert!(car.get_speed() > 0.0);
    }

    #[test]
    fn test_collision_restores_pose_and_rebounds() {
        let mut car = CarPhysics::new();
        let rotation = -std::f32::consts::FRAC_PI_2;
        car.set_pose(0.0, 1.0, 0.0, 0.0);
        car.accelerate(0.5);
        car.steer_left(0.1);
        car.collide(-16.0, 0.2, 12.0, rotation);
        assert_eq!(car.get_position(), vec![-16.0, 0.2, 12.0]);
        assert_eq!(car.get_rotation(), rotation);
        assert!(car.get_speed() < 0.0);
        assert!(car.get_speed() > -1.3);
        assert!(car.get_steering() < 0.2);
    }

    #[test]
    fn test_wall_collision_applies_normal_impulse() {
        let mut car = CarPhysics::new();
        car.set_velocity(2.0, 0.0);
        car.collide_with_normal(-1.0, 0.0, 0.5);
        assert!(car.get_position()[0] < 0.0);
        assert!(car.get_velocity()[0] < 0.0);
    }
}
