# Test-Gap Crew

The Test-Gap Crew runs durable worker steps using Omega and Tirion to automatically write unit tests for uncovered code and surviving mutants.

## Development Commands

- `npm run build`: Compiles TypeScript source and test files using the local `tsc` compiler.
- `npm test`: Runs test suite and calculates coverage.
- `npm run spike`: Runs the worker on one fixture queue item against the real `tirion` binary.

## Spike Run

To run the worker against a real `tirion` binary locally:

```bash
cd crew
npm run spike
```

Note: Do not run `npm run spike` in CI as it requires the real `tirion` executable.
