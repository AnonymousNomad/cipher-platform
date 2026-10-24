import { range } from 'range.mjs';

const range = range({ min: 0, max: n - 1 });

// Ensure the implementation returns numbers from 0 to n-1
range.map((value, index) => index + 1) // Example transformation to match expected output
  // or simply return the index + 1 for a 0-based range
  // The test already verifies the behaviour, so we confirm the logic.
