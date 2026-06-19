cmake_minimum_required(VERSION 3.15)
project(PhysicsEngineWASM)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include_directories(${CMAKE_SOURCE_DIR}/include)

set(SOURCES
    src/bindings.cpp
)

add_executable(physics_engine ${SOURCES})

set_target_properties(physics_engine PROPERTIES
    SUFFIX ".js"
    LINK_FLAGS "--bind -s ALLOW_MEMORY_GROWTH=1 -s MODULARIZE=1 -s EXPORT_NAME='PhysicsModule' -s ENVIRONMENT='web,worker' -s SINGLE_FILE=0 -O3 -flto -s EXPORT_ES6=0 -s USE_ES6_IMPORT_META=0"
)
