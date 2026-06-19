#ifndef RIGIDBODY_H
#define RIGIDBODY_H

#include "Vec3.h"
#include <cstdint>

namespace PhysicsEngine {

enum class BodyType : uint8_t {
    Static = 0,
    Dynamic = 1
};

enum class ShapeType : uint8_t {
    Sphere = 0,
    Box = 1,
    Plane = 2
};

struct RigidBody {
    uint32_t id;
    BodyType type;
    ShapeType shape;

    Vec3 position;
    Vec3 linearVelocity;
    Vec3 angularVelocity;

    Vec3 halfExtents;
    float radius;

    float mass;
    float invMass;
    float restitution;
    float friction;

    bool awake;

    RigidBody()
        : id(0), type(BodyType::Dynamic), shape(ShapeType::Sphere),
          radius(0.5f), mass(1.0f), invMass(1.0f),
          restitution(0.5f), friction(0.3f), awake(true) {
        halfExtents = Vec3(0.5f, 0.5f, 0.5f);
    }

    void setMass(float m) {
        if (type == BodyType::Static) {
            mass = 0.0f;
            invMass = 0.0f;
        } else {
            mass = m > 0.0001f ? m : 1.0f;
            invMass = 1.0f / mass;
        }
    }

    void makeStatic() {
        type = BodyType::Static;
        mass = 0.0f;
        invMass = 0.0f;
        linearVelocity = Vec3(0, 0, 0);
        angularVelocity = Vec3(0, 0, 0);
    }

    void applyForce(const Vec3& force) {
        if (type == BodyType::Dynamic) {
            linearVelocity += force * invMass;
            awake = true;
        }
    }

    void applyImpulse(const Vec3& impulse) {
        if (type == BodyType::Dynamic) {
            linearVelocity += impulse * invMass;
            awake = true;
        }
    }

    void integrate(float dt, const Vec3& gravity) {
        if (type != BodyType::Dynamic || !awake) return;

        linearVelocity += gravity * dt;

        float damping = 0.998f;
        linearVelocity *= damping;
        angularVelocity *= damping;

        position += linearVelocity * dt;

        if (linearVelocity.lengthSquared() < 0.0001f &&
            angularVelocity.lengthSquared() < 0.0001f) {
            linearVelocity = Vec3(0, 0, 0);
            angularVelocity = Vec3(0, 0, 0);
            awake = false;
        }
    }
};

}

#endif
