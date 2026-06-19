#include <emscripten/bind.h>
#include <emscripten/val.h>
#include "PhysicsWorld.h"

using namespace emscripten;
using namespace PhysicsEngine;

val getStateBufferWrapper(PhysicsWorld& world) {
    size_t size = 0;
    const uint8_t* buffer = world.getStateBuffer(size);
    return val(typed_memory_view(size, buffer));
}

EMSCRIPTEN_BINDINGS(physics_engine) {
    class_<PhysicsWorld>("PhysicsWorld")
        .constructor<>()
        .function("addSphere", &PhysicsWorld::addSphere)
        .function("addBox", &PhysicsWorld::addBox)
        .function("addStaticPlane", &PhysicsWorld::addStaticPlane)
        .function("addStaticBox", &PhysicsWorld::addStaticBox)
        .function("removeBody", &PhysicsWorld::removeBody)
        .function("setBodyVelocity", &PhysicsWorld::setBodyVelocity)
        .function("setBodyPosition", &PhysicsWorld::setBodyPosition)
        .function("setGravity", &PhysicsWorld::setGravity)
        .function("setSolverParameters", &PhysicsWorld::setSolverParameters)
        .function("step", &PhysicsWorld::step)
        .function("getBodyCount", &PhysicsWorld::getBodyCount)
        .function("getDynamicBodyCount", &PhysicsWorld::getDynamicBodyCount)
        .function("getBodyId", &PhysicsWorld::getBodyId)
        .function("getBodyShape", &PhysicsWorld::getBodyShape)
        .function("getBodyPosX", &PhysicsWorld::getBodyPosX)
        .function("getBodyPosY", &PhysicsWorld::getBodyPosY)
        .function("getBodyPosZ", &PhysicsWorld::getBodyPosZ)
        .function("getBodyRadius", &PhysicsWorld::getBodyRadius)
        .function("getBodyHalfX", &PhysicsWorld::getBodyHalfX)
        .function("getBodyHalfY", &PhysicsWorld::getBodyHalfY)
        .function("getBodyHalfZ", &PhysicsWorld::getBodyHalfZ)
        .function("getStateBuffer", &getStateBufferWrapper)
        .function("clear", &PhysicsWorld::clear);
}
