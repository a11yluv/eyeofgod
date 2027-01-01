#include <stdint.h>

void *memset(void *destination, int value, __SIZE_TYPE__ length) {
  volatile unsigned char *out = (volatile unsigned char *)destination;
  for (__SIZE_TYPE__ i = 0; i < length; i++) out[i] = (unsigned char)value;
  return destination;
}

static uint32_t heap_next = 131072u;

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
  for (uint32_t step = 0; step < steps; step++) current = (current * current) % modulus;
  return (uint32_t)current;
}

static void mersenne521_square(uint32_t *value) {
  uint32_t product[34] = {0};
  for (uint32_t i = 0; i < 17; i++) {
    uint64_t carry = 0;
    for (uint32_t j = 0; j < 17; j++) {
      uint64_t current = (uint64_t)value[i] * value[j] + product[i + j] + carry;
      product[i + j] = (uint32_t)current;
      carry = current >> 32;
    }
    uint32_t index = i + 17;
    while (carry && index < 34) {
      uint64_t current = (uint64_t)product[index] + carry;
      product[index] = (uint32_t)current;
      carry = current >> 32;
      index++;
    }
  }
  uint32_t folded[17];
  uint64_t carry = 0;
  for (uint32_t i = 0; i < 17; i++) {
    uint32_t low = product[i];
    if (i == 16) low &= 0x1ffu;
    uint32_t high = (product[16 + i] >> 9) | (product[17 + i] << 23);
    uint64_t sum = (uint64_t)low + high + carry;
    folded[i] = (uint32_t)sum;
    carry = sum >> 32;
  }
  for (uint32_t fold = 0; fold < 2 && (folded[16] >> 9); fold++) {
    uint32_t excess = folded[16] >> 9;
    folded[16] &= 0x1ffu;
    uint64_t addCarry = excess;
    for (uint32_t i = 0; i < 17 && addCarry; i++) {
      uint64_t sum = (uint64_t)folded[i] + addCarry;
      folded[i] = (uint32_t)sum;
      addCarry = sum >> 32;
    }
  }
  uint32_t isModulus = folded[16] == 0x1ffu;
  for (uint32_t i = 0; i < 16 && isModulus; i++) if (folded[i] != 0xffffffffu) isModulus = 0;
  if (isModulus) for (uint32_t i = 0; i < 17; i++) folded[i] = 0;
  for (uint32_t i = 0; i < 17; i++) value[i] = folded[i];
}

__attribute__((visibility("default")))
uint32_t eog_modular_work(uint32_t pointer, uint32_t steps) {
  if (pointer == 0u) return 0u;
  uint32_t *value = (uint32_t *)(uintptr_t)pointer;
  for (uint32_t step = 0; step < steps; step++) mersenne521_square(value);
  return value[0];
}
