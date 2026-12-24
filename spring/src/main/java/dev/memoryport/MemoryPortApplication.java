package dev.memoryport;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class MemoryPortApplication {

	public static void main(String[] args) {
		System.exit(SpringApplication.exit(SpringApplication.run(MemoryPortApplication.class, args)));
	}

}
