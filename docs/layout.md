# Project layout

```text
recallferry/
├── README.md                 Short pitch, quick start, navigation guide
├── LICENSE                   MIT
├── CONTRIBUTING.md
├── package.json              CLI package metadata and bin entry
├── server.json               MCP registry manifest prepared for a future publish
├── src/                      TypeScript source
│   ├── cli.ts                Command parsing and terminal output
│   ├── mcp.ts                Stdio MCP server
│   ├── guide.ts              Guided setup
│   ├── pipeline.ts           Inspect, merge, redact, convert
│   ├── detect.ts             Format detection
│   ├── parsers/              Vendor and generic readers
│   ├── writers.ts            Portable and agent memory writers
│   ├── redact.ts             Secret and identifier redaction
│   ├── zip.ts                Local ZIP reader and test ZIP writer
│   └── tar.ts                Local tar and tgz reader
├── tests/                    node:test suite and synthetic fixtures
├── examples/synthetic/       End-to-end sample exports
├── hosted/                   Remote Streamable HTTP MCP demo for synthetic samples
├── docs/                     Guides linked from the README
├── skills/recallferry/       Agent Skill for the skills ecosystem
└── spring/                   Java 21 Spring Boot CLI with optional Spring AI enrichment and MCP tools
    ├── pom.xml
    └── src/main/java/dev/recallferry/
```

`dist/` is produced by `npm run build` and is the TypeScript CLI output. It is not edited by hand.

`hosted/` is the public remote demo. It reuses the compiled TypeScript pipeline and the synthetic examples. It is separate from the local stdio MCP server.

`spring/target/` is produced by Maven and contains `recallferry-spring.jar`. It is not edited by hand. The Spring module is documented in [Spring AI module](spring.md). The MCP server is documented in [MCP server](mcp.md).
