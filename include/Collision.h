#ifndef COLLISION_H
#define COLLISION_H

#include "Vec3.h"
#include "RigidBody.h"
#include <algorithm>
#include <vector>
#include <cstdint>

namespace PhysicsEngine {

struct CollisionInfo {
    bool collided;
    Vec3 normal;
    float penetration;
    Vec3 contactPoint;

    CollisionInfo() : collided(false), penetration(0.0f) {}
};

struct CollisionPair {
    uint32_t indexA;
    uint32_t indexB;
    CollisionInfo info;

    float accumulatedNormalImpulse;
    float accumulatedTangentImpulse;
    float bias;
    float effectiveMassNormal;
    float effectiveMassTangent;
    Vec3 tangent;

    CollisionPair()
        : indexA(0), indexB(0),
          accumulatedNormalImpulse(0.0f),
          accumulatedTangentImpulse(0.0f),
          bias(0.0f),
          effectiveMassNormal(0.0f),
          effectiveMassTangent(0.0f) {}
};

namespace Collision {

inline CollisionInfo sphereVsSphere(const RigidBody& a, const RigidBody& b) {
    CollisionInfo info;
    Vec3 delta = b.position - a.position;
    float distSq = delta.lengthSquared();
    float radiusSum = a.radius + b.radius;
    float radiusSumSq = radiusSum * radiusSum;

    if (distSq >= radiusSumSq) return info;

    float dist = std::sqrt(distSq);
    info.collided = true;

    if (dist < 1e-8f) {
        info.normal = Vec3(0, 1, 0);
        info.penetration = radiusSum;
        info.contactPoint = a.position;
    } else {
        info.normal = delta / dist;
        info.penetration = radiusSum - dist;
        info.contactPoint = a.position + info.normal * a.radius;
    }
    return info;
}

inline CollisionInfo sphereVsPlane(const RigidBody& sphere, const RigidBody& plane) {
    CollisionInfo info;
    float dist = sphere.position.y - plane.position.y;
    if (dist >= sphere.radius) return info;

    info.collided = true;
    info.normal = Vec3(0, 1, 0);
    info.penetration = sphere.radius - dist;
    info.contactPoint = Vec3(sphere.position.x, plane.position.y, sphere.position.z);
    return info;
}

inline CollisionInfo boxVsPlane(const RigidBody& box, const RigidBody& plane) {
    CollisionInfo info;
    float lowestY = box.position.y - box.halfExtents.y;
    if (lowestY >= plane.position.y) return info;

    info.collided = true;
    info.normal = Vec3(0, 1, 0);
    info.penetration = plane.position.y - lowestY;
    info.contactPoint = Vec3(box.position.x, plane.position.y, box.position.z);
    return info;
}

inline CollisionInfo sphereVsBox(const RigidBody& sphere, const RigidBody& box) {
    CollisionInfo info;

    Vec3 closestPoint(
        std::max(box.position.x - box.halfExtents.x, std::min(sphere.position.x, box.position.x + box.halfExtents.x)),
        std::max(box.position.y - box.halfExtents.y, std::min(sphere.position.y, box.position.y + box.halfExtents.y)),
        std::max(box.position.z - box.halfExtents.z, std::min(sphere.position.z, box.position.z + box.halfExtents.z))
    );

    Vec3 delta = sphere.position - closestPoint;
    float distSq = delta.lengthSquared();

    if (distSq >= sphere.radius * sphere.radius) return info;

    info.collided = true;
    float dist = std::sqrt(distSq);

    if (dist < 1e-8f) {
        info.normal = Vec3(0, 1, 0);
        info.penetration = sphere.radius;
    } else {
        info.normal = delta / dist;
        info.penetration = sphere.radius - dist;
    }
    info.contactPoint = closestPoint;
    return info;
}

inline CollisionInfo boxVsBox(const RigidBody& a, const RigidBody& b) {
    CollisionInfo info;

    Vec3 delta = b.position - a.position;
    Vec3 extentsSum = a.halfExtents + b.halfExtents;

    float overlapX = extentsSum.x - std::abs(delta.x);
    if (overlapX <= 0) return info;
    float overlapY = extentsSum.y - std::abs(delta.y);
    if (overlapY <= 0) return info;
    float overlapZ = extentsSum.z - std::abs(delta.z);
    if (overlapZ <= 0) return info;

    info.collided = true;

    if (overlapX < overlapY && overlapX < overlapZ) {
        info.penetration = overlapX;
        info.normal = Vec3(delta.x > 0 ? 1.0f : -1.0f, 0, 0);
    } else if (overlapY < overlapZ) {
        info.penetration = overlapY;
        info.normal = Vec3(0, delta.y > 0 ? 1.0f : -1.0f, 0);
    } else {
        info.penetration = overlapZ;
        info.normal = Vec3(0, 0, delta.z > 0 ? 1.0f : -1.0f);
    }

    info.contactPoint = (a.position + b.position) * 0.5f;
    return info;
}

inline CollisionInfo detect(const RigidBody& a, const RigidBody& b) {
    if (a.shape == ShapeType::Sphere && b.shape == ShapeType::Sphere) {
        return sphereVsSphere(a, b);
    } else if (a.shape == ShapeType::Sphere && b.shape == ShapeType::Plane) {
        return sphereVsPlane(a, b);
    } else if (a.shape == ShapeType::Plane && b.shape == ShapeType::Sphere) {
        CollisionInfo info = sphereVsPlane(b, a);
        if (info.collided) {
            info.normal = info.normal.negate();
        }
        return info;
    } else if (a.shape == ShapeType::Box && b.shape == ShapeType::Plane) {
        return boxVsPlane(a, b);
    } else if (a.shape == ShapeType::Plane && b.shape == ShapeType::Box) {
        CollisionInfo info = boxVsPlane(b, a);
        if (info.collided) {
            info.normal = info.normal.negate();
        }
        return info;
    } else if (a.shape == ShapeType::Sphere && b.shape == ShapeType::Box) {
        return sphereVsBox(a, b);
    } else if (a.shape == ShapeType::Box && b.shape == ShapeType::Sphere) {
        CollisionInfo info = sphereVsBox(b, a);
        if (info.collided) {
            info.normal = info.normal.negate();
        }
        return info;
    } else if (a.shape == ShapeType::Box && b.shape == ShapeType::Box) {
        return boxVsBox(a, b);
    }

    return CollisionInfo();
}

inline bool broadphaseAABB(const RigidBody& a, const RigidBody& b) {
    Vec3 aMin, aMax, bMin, bMax;

    if (a.shape == ShapeType::Sphere) {
        aMin = a.position - Vec3(a.radius, a.radius, a.radius);
        aMax = a.position + Vec3(a.radius, a.radius, a.radius);
    } else if (a.shape == ShapeType::Box) {
        aMin = a.position - a.halfExtents;
        aMax = a.position + a.halfExtents;
    } else {
        aMin = Vec3(-1e6f, a.position.y - 0.1f, -1e6f);
        aMax = Vec3(1e6f, a.position.y + 0.1f, 1e6f);
    }

    if (b.shape == ShapeType::Sphere) {
        bMin = b.position - Vec3(b.radius, b.radius, b.radius);
        bMax = b.position + Vec3(b.radius, b.radius, b.radius);
    } else if (b.shape == ShapeType::Box) {
        bMin = b.position - b.halfExtents;
        bMax = b.position + b.halfExtents;
    } else {
        bMin = Vec3(-1e6f, b.position.y - 0.1f, -1e6f);
        bMax = Vec3(1e6f, b.position.y + 0.1f, 1e6f);
    }

    return (aMin.x <= bMax.x && aMax.x >= bMin.x) &&
           (aMin.y <= bMax.y && aMax.y >= bMin.y) &&
           (aMin.z <= bMax.z && aMax.z >= bMin.z);
}

inline void setupCollisionPair(CollisionPair& pair,
                               RigidBody& a, RigidBody& b,
                               const CollisionInfo& info,
                               float baumgarte, float minPenetration) {
    pair.info = info;

    float totalInvMass = a.invMass + b.invMass;
    if (totalInvMass < 1e-8f) return;

    pair.effectiveMassNormal = 1.0f / totalInvMass;
    pair.effectiveMassTangent = 1.0f / totalInvMass;

    float penetration = info.penetration;
    if (penetration > minPenetration) {
        pair.bias = -baumgarte * (penetration - minPenetration);
    } else {
        pair.bias = 0.0f;
    }

    Vec3 relVel = b.linearVelocity - a.linearVelocity;
    float velAlongNormal = relVel.dot(info.normal);

    Vec3 tangent = relVel - info.normal * velAlongNormal;
    float tangentLen = tangent.length();
    if (tangentLen > 1e-8f) {
        pair.tangent = tangent / tangentLen;
    } else {
        pair.tangent = Vec3(1, 0, 0);
        if (std::abs(pair.tangent.dot(info.normal)) > 0.99f) {
            pair.tangent = Vec3(0, 1, 0);
        }
    }

    pair.accumulatedNormalImpulse = 0.0f;
    pair.accumulatedTangentImpulse = 0.0f;
}

inline void solveVelocityConstraint(CollisionPair& pair,
                                    RigidBody& a, RigidBody& b,
                                    float restitution, float friction,
                                    float dt) {
    float invMassA = a.invMass;
    float invMassB = b.invMass;
    float totalInvMass = invMassA + invMassB;
    if (totalInvMass < 1e-8f) return;

    const Vec3& normal = pair.info.normal;
    const Vec3& tangent = pair.tangent;

    Vec3 relVel = b.linearVelocity - a.linearVelocity;
    float velAlongNormal = relVel.dot(normal);

    float j = -(velAlongNormal + pair.bias + restitution * std::max(velAlongNormal, 0.0f));
    j *= pair.effectiveMassNormal;

    float oldImpulse = pair.accumulatedNormalImpulse;
    pair.accumulatedNormalImpulse = std::max(oldImpulse + j, 0.0f);
    float deltaImpulse = pair.accumulatedNormalImpulse - oldImpulse;

    Vec3 impulse = normal * deltaImpulse;
    if (a.type == BodyType::Dynamic) {
        a.linearVelocity -= impulse * invMassA;
        a.awake = true;
    }
    if (b.type == BodyType::Dynamic) {
        b.linearVelocity += impulse * invMassB;
        b.awake = true;
    }

    relVel = b.linearVelocity - a.linearVelocity;
    float velAlongTangent = relVel.dot(tangent);

    float jt = -velAlongTangent * pair.effectiveMassTangent;

    float maxFriction = friction * pair.accumulatedNormalImpulse;
    float oldTangentImpulse = pair.accumulatedTangentImpulse;
    pair.accumulatedTangentImpulse = std::max(-maxFriction, std::min(oldTangentImpulse + jt, maxFriction));
    float deltaTangentImpulse = pair.accumulatedTangentImpulse - oldTangentImpulse;

    Vec3 tangentImpulse = tangent * deltaTangentImpulse;
    if (a.type == BodyType::Dynamic) {
        a.linearVelocity -= tangentImpulse * invMassA;
    }
    if (b.type == BodyType::Dynamic) {
        b.linearVelocity += tangentImpulse * invMassB;
    }
}

inline void solvePositionConstraint(CollisionPair& pair,
                                    RigidBody& a, RigidBody& b,
                                    float slop, float maxCorrectionPercent) {
    const CollisionInfo& info = pair.info;
    if (!info.collided) return;

    float invMassA = a.invMass;
    float invMassB = b.invMass;
    float totalInvMass = invMassA + invMassB;
    if (totalInvMass < 1e-8f) return;

    float penetration = info.penetration;
    float correction = std::min(penetration - slop, maxCorrectionPercent * 10.0f);
    if (correction <= 0.0f) return;

    float percent = 0.4f;
    Vec3 posCorrection = info.normal * (correction * percent / totalInvMass);

    if (a.type == BodyType::Dynamic) {
        a.position -= posCorrection * invMassA;
    }
    if (b.type == BodyType::Dynamic) {
        b.position += posCorrection * invMassB;
    }
}

}

}

#endif
