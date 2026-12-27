use wasm_bindgen::prelude::*;
use serde::{Deserialize, Serialize};

// Car physics constants
pub const MAX_SPEED: f32 = 100.0;
pub const ACCELERATION: f32 = 10.0;
pub const BRAKING: f32 = 20.0;
pub const STEERING_SPEED: f32 = 2.0;

#[derive(Serialize, Deserialize)]
pub struct CarState {
    pub speed: f32,
    pub steering: f32,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub rotation: f32,
}

impl Default for CarState {
    fn default() -> Self {
        CarState {
            speed: 0.0,
            steering: 0.0,
            x: 0.0,
            y: 1.0,
            z: 0.0,
            rotation: 0.0,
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

    // Acceleration (W/Up arrow)
    pub fn accelerate(&mut self, delta: f32) {
        self.state.speed = (self.state.speed + ACCELERATION * delta).min(MAX_SPEED);
    }

    // Braking (S/Down arrow)
    pub fn brake(&mut self, delta: f32) {
        self.state.speed = (self.state.speed - BRAKING * delta).max(0.0);
    }

    // Steering left (A/Left arrow)
    pub fn steer_left(&mut self, delta: f32) {
        self.state.steering = (self.state.steering + STEERING_SPEED * delta).min(1.0);
    }

    // Steering right (D/Right arrow)
    pub fn steer_right(&mut self, delta: f32) {
        self.state.steering = (self.state.steering - STEERING_SPEED * delta).max(-1.0);
    }

    // Return steering to center
    pub fn center_steering(&mut self, delta: f32) {
        self.state.steering *= 0.95; // Dampen steering
    }

    // Apply movement and update position
    pub fn update(&mut self, delta: f32) {
        // Calculate forward direction based on rotation
        let forward_x = (-self.state.rotation).sin();
        let forward_z = (-self.state.rotation).cos();
        
        // Move car
        self.state.x += forward_x * self.state.speed * delta * 0.1;
        self.state.z += forward_z * self.state.speed * delta * 0.1;
        
        // Update rotation based on steering
        self.state.rotation += self.state.steering * delta;
    }

    // Get current state as JSON
    pub fn get_state(&self) -> String {
        serde_json::to_string(&self.state).unwrap_or_default()
    }

    // Get individual values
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

    #[wasm_bindgen]
    pub fn set_pose(&mut self, x: f32, y: f32, z: f32, rotation: f32) {
        self.state.x = x;
        self.state.y = y;
        self.state.z = z;
        self.state.rotation = rotation;
    }

    #[wasm_bindgen]
    pub fn collide(&mut self, x: f32, y: f32, z: f32, rotation: f32) {
        self.set_pose(x, y, z, rotation);
        self.state.speed *= -0.2;
        self.state.steering *= 0.5;
    }

    // Reset car state
    pub fn reset(&mut self) {
        self.state = CarState::default();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_acceleration() {
        let mut car = CarPhysics::new();
        let delta = 0.016;
        
        for _ in 0..60 {
            car.accelerate(delta);
        }
        
        assert!(car.get_speed() > 0.0);
        assert!(car.get_speed() <= MAX_SPEED);
    }

    #[test]
    fn test_braking() {
        let mut car = CarPhysics::new();
        car.state.speed = 50.0;
        let delta = 0.016;
        
        for _ in 0..60 {
            car.brake(delta);
        }
        
        assert!(car.get_speed() < 50.0);
        assert!(car.get_speed() >= 0.0);
    }

    #[test]
    fn test_max_speed_limit() {
        let mut car = CarPhysics::new();
        let delta = 0.016;
        
        for _ in 0..700 {
            car.accelerate(delta);
        }
        
        assert_eq!(car.get_speed(), MAX_SPEED);
    }

    #[test]
    fn test_min_speed_limit() {
        let mut car = CarPhysics::new();
        car.state.speed = 10.0;
        let delta = 0.016;
        
        for _ in 0..300 {
            car.brake(delta);
        }
        
        assert_eq!(car.get_speed(), 0.0);
    }

    #[test]
    fn test_steering_left() {
        let mut car = CarPhysics::new();
        let delta = 0.016;
        
        for _ in 0..60 {
            car.steer_left(delta);
        }
        
        assert!(car.get_steering() > 0.0);
        assert!(car.get_steering() <= 1.0);
    }

    #[test]
    fn test_steering_right() {
        let mut car = CarPhysics::new();
        let delta = 0.016;
        
        for _ in 0..60 {
            car.steer_right(delta);
        }
        
        assert!(car.get_steering() < 0.0);
        assert!(car.get_steering() >= -1.0);
    }

    #[test]
    fn test_steering_limits() {
        let mut car = CarPhysics::new();
        let delta = 0.016;
        
        // Steer left to max
        for _ in 0..300 {
            car.steer_left(delta);
        }
        assert_eq!(car.get_steering(), 1.0);
        
        // Steer right to min
        for _ in 0..600 {
            car.steer_right(delta);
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
    fn test_collision_restores_pose_and_rebounds() {
        let mut car = CarPhysics::new();
        let rotation = -std::f32::consts::FRAC_PI_2;
        car.set_pose(0.0, 1.0, 0.0, 0.0);
        car.accelerate(1.0);
        car.steer_left(0.1);

        car.collide(-16.0, 0.2, 12.0, rotation);

        assert_eq!(car.get_position(), vec![-16.0, 0.2, 12.0]);
        assert_eq!(car.get_rotation(), rotation);
        assert!(car.get_speed() < 0.0);
        assert!(car.get_speed() > -2.1);
        assert!(car.get_steering() < 0.2);
    }
}
