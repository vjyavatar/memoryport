# Install

The TypeScript CLI requires Node.js 20 or newer. The Spring AI CLI requires Java 21 or newer and Maven. See [Spring AI module](spring.md) for that build.

## From this repository

```bash
git clone https://github.com/vjyavatar/recallferry.git
cd recallferry
npm install
npm run build
node dist/cli.js --help
node dist/cli.js mcp
```

## Local npx check

After `npm run build`, you can run the package binary from the repository root:

```bash
npx --no-install recallferry --help
```

## After an npm publish

Once the package is published, the intended install path is:

```bash
npx recallferry --help
```

This project does not publish to npm by itself. Until a publish happens, use the repository build above.

## Spring AI CLI

```bash
mvn -f spring/pom.xml test
mvn -f spring/pom.xml -DskipTests package
java -jar spring/target/recallferry-spring.jar --help
java -jar spring/target/recallferry-spring.jar mcp
```

The Spring tests do not need a model API key. The default Spring CLI does not call a model. Optional enrichment is described in [Spring AI module](spring.md).

## What install does not do

- It does not create an account.
- It does not download ChatGPT, Claude, or Gemini exports.
- It does not send export contents anywhere.
