package dev.recallferry;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ConfigurableApplicationContext;

@SpringBootApplication
public class RecallFerryApplication {

	public static void main(String[] args) {
		boolean mcp = false;
		for (String arg : args) {
			if ("mcp".equals(arg)) {
				mcp = true;
				break;
			}
		}
		if (mcp) {
			System.setProperty("recallferry.cli.enabled", "false");
			System.setProperty("spring.ai.mcp.server.enabled", "true");
			System.setProperty("spring.ai.mcp.server.stdio", "true");
			System.setProperty("spring.ai.mcp.server.name", "recallferry");
			System.setProperty("spring.ai.mcp.server.version", "0.3.0");
			System.setProperty("spring.main.banner-mode", "off");
			System.setProperty("logging.pattern.console", "");
			ConfigurableApplicationContext context = SpringApplication.run(RecallFerryApplication.class, args);
			Runtime.getRuntime().addShutdownHook(new Thread(context::close));
			return;
		}
		System.exit(SpringApplication.exit(SpringApplication.run(RecallFerryApplication.class, args)));
	}

}
