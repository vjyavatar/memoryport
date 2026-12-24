package dev.memoryport;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ConfigurableApplicationContext;

@SpringBootApplication
public class MemoryPortApplication {

	public static void main(String[] args) {
		boolean mcp = false;
		for (String arg : args) {
			if ("mcp".equals(arg)) {
				mcp = true;
				break;
			}
		}
		if (mcp) {
			System.setProperty("memoryport.cli.enabled", "false");
			System.setProperty("spring.ai.mcp.server.enabled", "true");
			System.setProperty("spring.ai.mcp.server.stdio", "true");
			System.setProperty("spring.ai.mcp.server.name", "memoryport");
			System.setProperty("spring.ai.mcp.server.version", "0.2.0");
			System.setProperty("spring.main.banner-mode", "off");
			System.setProperty("logging.pattern.console", "");
			ConfigurableApplicationContext context = SpringApplication.run(MemoryPortApplication.class, args);
			Runtime.getRuntime().addShutdownHook(new Thread(context::close));
			return;
		}
		System.exit(SpringApplication.exit(SpringApplication.run(MemoryPortApplication.class, args)));
	}

}
