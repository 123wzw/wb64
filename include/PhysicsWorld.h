#ifndef PHYSICSWORLD_H
#define PHYSICSWORLD_H

#include "RigidBody.h"
#include "Collision.h"
#include <vector>
#include <cstdint>
#include <cstring>

namespace PhysicsEngine {

struct BodyState {
    float id;
    float shape;
    float x, y, z;
    float size;
} __attribute__((packed));

class PhysicsWorld {
private:
    std::vector<RigidBody> bodies;
    std::vector<CollisionPair> collisionPairs;
    std::vector<BodyState> stateBuffer;
    uint32_t nextId;
    float gravity;

    float baumgarte;
    float slop;
    int velocityIterations;
    int positionIterations;

    void generateCollisionPairs() {
        collisionPairs.clear();

        for (size_t i = 0; i < bodies.size(); ++i) {
            RigidBody& a = bodies[i];

            for (size_t j = i + 1; j < bodies.size(); ++j) {
                RigidBody& b = bodies[j];

                if (a.type == BodyType::Static && b.type == BodyType::Static)
                    continue;

                if (!a.awake && !b.awake)
                    continue;

                if (!Collision::broadphaseAABB(a, b))
                    continue;

                CollisionInfo info = Collision::detect(a, b);
                if (!info.collided)
                    continue;

                CollisionPair pair;
                pair.indexA = static_cast<uint32_t>(i);
                pair.indexB = static_cast<uint32_t>(j);
                pair.info = info;
                collisionPairs.push_back(pair);
            }
        }
    }

    void solveVelocities(float dt) {
        for (int iter = 0; iter < velocityIterations; ++iter) {
            for (auto& pair : collisionPairs) {
                RigidBody& a = bodies[pair.indexA];
                RigidBody& b = bodies[pair.indexB];

                float restitution = std::min(a.restitution, b.restitution);
                float friction = std::min(a.friction, b.friction);

                Collision::solveVelocityConstraint(pair, a, b, restitution, friction, dt);
            }
        }
    }

    void solvePositions() {
        for (int iter = 0; iter < positionIterations; ++iter) {
            for (auto& pair : collisionPairs) {
                RigidBody& a = bodies[pair.indexA];
                RigidBody& b = bodies[pair.indexB];

                Collision::solvePositionConstraint(pair, a, b, slop, 0.2f);
            }
        }
    }

    void integrateBodies(float dt) {
        Vec3 gravityVec(0.0f, gravity, 0.0f);
        for (auto& body : bodies) {
            body.integrate(dt, gravityVec);
        }
    }

public:
    PhysicsWorld()
        : nextId(1), gravity(-9.81f),
          baumgarte(0.2f), slop(0.01f),
          velocityIterations(8), positionIterations(4) {}

    void setSolverParameters(int velIters, int posIters, float baumgarte_, float slop_) {
        velocityIterations = velIters;
        positionIterations = posIters;
        baumgarte = baumgarte_;
        slop = slop_;
    }

    uint32_t addSphere(float radius, float mass,
                       float x, float y, float z,
                       float restitution = 0.5f, float friction = 0.3f) {
        RigidBody body;
        body.id = nextId++;
        body.shape = ShapeType::Sphere;
        body.type = BodyType::Dynamic;
        body.radius = radius;
        body.position = Vec3(x, y, z);
        body.restitution = restitution;
        body.friction = friction;
        body.setMass(mass);
        bodies.push_back(body);
        return body.id;
    }

    uint32_t addBox(float hx, float hy, float hz, float mass,
                    float x, float y, float z,
                    float restitution = 0.3f, float friction = 0.5f) {
        RigidBody body;
        body.id = nextId++;
        body.shape = ShapeType::Box;
        body.type = BodyType::Dynamic;
        body.halfExtents = Vec3(hx, hy, hz);
        body.position = Vec3(x, y, z);
        body.restitution = restitution;
        body.friction = friction;
        body.setMass(mass);
        bodies.push_back(body);
        return body.id;
    }

    uint32_t addStaticPlane(float y, float restitution = 0.2f, float friction = 0.8f) {
        RigidBody body;
        body.id = nextId++;
        body.shape = ShapeType::Plane;
        body.makeStatic();
        body.position = Vec3(0, y, 0);
        body.restitution = restitution;
        body.friction = friction;
        bodies.push_back(body);
        return body.id;
    }

    uint32_t addStaticBox(float hx, float hy, float hz,
                          float x, float y, float z,
                          float restitution = 0.2f, float friction = 0.7f) {
        RigidBody body;
        body.id = nextId++;
        body.shape = ShapeType::Box;
        body.makeStatic();
        body.halfExtents = Vec3(hx, hy, hz);
        body.position = Vec3(x, y, z);
        body.restitution = restitution;
        body.friction = friction;
        bodies.push_back(body);
        return body.id;
    }

    void removeBody(uint32_t id) {
        for (auto it = bodies.begin(); it != bodies.end(); ++it) {
            if (it->id == id) {
                bodies.erase(it);
                return;
            }
        }
    }

    void setBodyVelocity(uint32_t id, float vx, float vy, float vz) {
        for (auto& body : bodies) {
            if (body.id == id) {
                body.linearVelocity = Vec3(vx, vy, vz);
                body.awake = true;
                return;
            }
        }
    }

    void setBodyPosition(uint32_t id, float x, float y, float z) {
        for (auto& body : bodies) {
            if (body.id == id) {
                body.position = Vec3(x, y, z);
                body.awake = true;
                return;
            }
        }
    }

    void setGravity(float g) {
        gravity = g;
    }

    void step(float dt) {
        if (dt <= 0) return;

        const int maxSubSteps = 3;
        float subDt = dt / static_cast<float>(maxSubSteps);
        float minSubDt = 1.0f / 180.0f;
        if (subDt > minSubDt) {
            int extraSteps = static_cast<int>(subDt / minSubDt);
            extraSteps = std::min(extraSteps, 10);
            subDt = dt / static_cast<float>(maxSubSteps + extraSteps);
        }

        const int totalSteps = static_cast<int>(dt / subDt);
        const int actualSteps = std::max(1, std::min(totalSteps, 16));
        subDt = dt / static_cast<float>(actualSteps);

        for (int s = 0; s < actualSteps; ++s) {
            integrateBodies(subDt);
            generateCollisionPairs();

            for (auto& pair : collisionPairs) {
                RigidBody& a = bodies[pair.indexA];
                RigidBody& b = bodies[pair.indexB];
                Collision::setupCollisionPair(pair, a, b, pair.info, baumgarte, slop);
            }

            solveVelocities(subDt);
            solvePositions();
        }
    }

    size_t getBodyCount() const {
        return bodies.size();
    }

    uint32_t getBodyId(size_t index) const {
        if (index < bodies.size()) return bodies[index].id;
        return 0;
    }

    int getBodyShape(uint32_t id) const {
        for (const auto& body : bodies) {
            if (body.id == id) return static_cast<int>(body.shape);
        }
        return -1;
    }

    float getBodyPosX(uint32_t id) const {
        for (const auto& body : bodies) {
            if (body.id == id) return body.position.x;
        }
        return 0.0f;
    }

    float getBodyPosY(uint32_t id) const {
        for (const auto& body : bodies) {
            if (body.id == id) return body.position.y;
        }
        return 0.0f;
    }

    float getBodyPosZ(uint32_t id) const {
        for (const auto& body : bodies) {
            if (body.id == id) return body.position.z;
        }
        return 0.0f;
    }

    float getBodyRadius(uint32_t id) const {
        for (const auto& body : bodies) {
            if (body.id == id) return body.radius;
        }
        return 0.0f;
    }

    float getBodyHalfX(uint32_t id) const {
        for (const auto& body : bodies) {
            if (body.id == id) return body.halfExtents.x;
        }
        return 0.0f;
    }

    float getBodyHalfY(uint32_t id) const {
        for (const auto& body : bodies) {
            if (body.id == id) return body.halfExtents.y;
        }
        return 0.0f;
    }

    float getBodyHalfZ(uint32_t id) const {
        for (const auto& body : bodies) {
            if (body.id == id) return body.halfExtents.z;
        }
        return 0.0f;
    }

    size_t getDynamicBodyCount() const {
        size_t count = 0;
        for (const auto& body : bodies) {
            if (body.shape != ShapeType::Plane || body.type == BodyType::Dynamic)
                count++;
        }
        return count;
    }

    const uint8_t* getStateBuffer(size_t& outSize) {
        size_t dynamicCount = 0;
        for (const auto& body : bodies) {
            if (body.shape != ShapeType::Plane || body.type == BodyType::Dynamic)
                dynamicCount++;
        }

        stateBuffer.resize(dynamicCount);

        size_t idx = 0;
        for (const auto& body : bodies) {
            if (body.shape == ShapeType::Plane && body.type == BodyType::Static)
                continue;

            BodyState& state = stateBuffer[idx];
            state.id = static_cast<float>(body.id);
            state.shape = static_cast<float>(body.shape);
            state.x = body.position.x;
            state.y = body.position.y;
            state.z = body.position.z;
            if (body.shape == ShapeType::Sphere) {
                state.size = body.radius;
            } else if (body.shape == ShapeType::Box) {
                state.size = body.halfExtents.x;
            } else {
                state.size = 0.0f;
            }
            idx++;
        }

        outSize = stateBuffer.size() * sizeof(BodyState);
        return reinterpret_cast<const uint8_t*>(stateBuffer.data());
    }

    void clear() {
        bodies.clear();
        collisionPairs.clear();
        stateBuffer.clear();
        nextId = 1;
    }
};

}

#endif
