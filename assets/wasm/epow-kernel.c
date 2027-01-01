#include <stdint.h>

static uint32_t heap_next = 4096u;

__attribute__((visibility("default")))
uint32_t eog_alloc(uint32_t bytes) {
  uint32_t start = (heap_next + 15u) & ~15u;
  uint32_t end = start + bytes;
  if (end < start) return 0u;
  heap_next = end;
  return start;
}

__attribute__((visibility("default")))
uint32_t eog_mix_memory(uint32_t pointer, uint32_t words,
                        uint32_t rounds, uint32_t accesses,
                        uint32_t seed) {
  if (words == 0u || pointer == 0u) return 0u;
  uint32_t *memory = (uint32_t *)(uintptr_t)pointer;
  for (uint32_t index = 0; index < words; index++) {
    seed = ((seed ^ index) * 1664525u) + 1013904223u;
    memory[index] = seed;
  }
  for (uint32_t round = 0; round < rounds; round++) {
    for (uint32_t access = 0; access < accesses; access++) {
      seed = ((seed ^ (round + access)) * 1664525u) + 1013904223u;
      uint32_t index = seed % words;
      uint32_t next = (index + 104729u) % words;
      memory[index] = memory[index] ^ memory[next] ^ seed;
    }
  }
  return seed;
}

__attribute__((visibility("default")))
uint32_t eog_submath(uint32_t value, uint32_t steps) {
  const uint64_t modulus = 4294967291ull;
  uint64_t current = value;
  for (uint32_t step = 0; step < steps; step++) {
    current = (current * current) % modulus;
  }
  return (uint32_t)current;
}
