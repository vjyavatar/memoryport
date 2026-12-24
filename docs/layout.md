# Project layout

```text
memoryport/
├── README.md                 Short pitch, quick start, navigation guide
├── LICENSE                   MIT
├── CONTRIBUTING.md
├── package.json              CLI package metadata and bin entry
├── src/                      TypeScript source
│   ├── cli.ts                Command parsing and terminal output
│   ├── pipeline.ts           Inspect, merge, redact, convert
│   ├── detect.ts             Format detection
│   ├── parsers/              ChatGPT, Claude, Gemini, generic readers
│   ├── writers.ts            Portable and agent memory writers
│   ├── redact.ts             Secret and identifier redaction
│   └── zip.ts                Local ZIP reader and test ZIP writer
├── tests/                    node:test suite and synthetic fixtures
├── examples/synthetic/       End-to-end sample exports
├── docs/                     Guides linked from the README
├── skills/memoryport/        Agent Skill for the skills ecosystem
└── spring/                   Java 21 Spring Boot CLI with optional Spring AI enrichment
    ├── pom.xml
    └── src/main/java/dev/memoryport/
```

`dist/` is produced by `npm run build` and is the TypeScript CLI output. It is not edited by hand.

`spring/target/` is produced by Maven and contains `memoryport-spring.jar`. It is not edited by hand. The Spring module is documented in [Spring AI module](spring.md).
