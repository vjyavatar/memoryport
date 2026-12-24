# Synthetic example

These files are invented sample exports. They contain no real personal data.

From the repository root, after `npm install && npm run build`:

```bash
node dist/cli.js preview examples/synthetic/chatgpt examples/synthetic/claude examples/synthetic/gemini
node dist/cli.js convert examples/synthetic/chatgpt examples/synthetic/claude examples/synthetic/gemini --all --write --out ./recallferry-out
```

The Spring CLI can preview the same files after `mvn -f spring/pom.xml -DskipTests package`:

```bash
java -jar spring/target/recallferry-spring.jar preview examples/synthetic/chatgpt examples/synthetic/claude examples/synthetic/gemini
```

