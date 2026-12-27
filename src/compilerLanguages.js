import { cpp } from "@codemirror/lang-cpp";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";

export const languageConfigs = {
  javascript: {
    label: "JavaScript",
    eyebrow: "Browser Runner",
    extension: javascript({ jsx: true }),
    showInput: false,
    starter: `function greet(name) {
  return \`Hello, \${name}!\`;
}

console.log(greet("Coder"));
console.log(2 + 2);`,
  },
  python: {
    label: "Python",
    eyebrow: "Server Runner",
    extension: python(),
    showInput: true,
    starter: `import sys
name = sys.stdin.readline().rstrip("\\r\\n") or "Coder"
print(f"Hello, {name}!")
print(2 + 2)`,
    stdin: "Coder",
  },
  java: {
    label: "Java",
    eyebrow: "Server Runner",
    extension: java(),
    showInput: true,
    starter: `import java.util.Scanner;

public class Main {
  public static void main(String[] args) {
    Scanner input = new Scanner(System.in);
    String name = input.hasNextLine() ? input.nextLine() : "";
    if (name.isEmpty()) name = "Coder";
    System.out.println("Hello, " + name + "!");
    System.out.println(2 + 2);
  }
}`,
    stdin: "Coder",
  },
  cpp: {
    label: "C++",
    eyebrow: "Server Runner",
    extension: cpp(),
    showInput: true,
    starter: `#include <iostream>
#include <string>
using namespace std;

int main() {
  string name;
  getline(cin, name);
  if (name.empty()) {
    name = "Coder";
  }
  cout << "Hello, " << name << "!" << endl;
  cout << 2 + 2 << endl;
  return 0;
}`,
    stdin: "Coder",
  },
  html: {
    label: "HTML",
    eyebrow: "Live Preview",
    extension: html(),
    showInput: false,
    starter: `<!doctype html>
<html>
  <head>
    <style>
      body {
        font-family: Arial, sans-serif;
        padding: 24px;
      }
      h1 {
        color: #0f766e;
      }
    </style>
  </head>
  <body>
    <h1>Hello, Coder!</h1>
    <details>
      <summary>Click me</summary>
      <p>HTML and CSS preview runs here. Use the JavaScript editor for scripts.</p>
    </details>
  </body>
</html>`,
  },
  css: {
    label: "CSS",
    eyebrow: "Style Preview",
    extension: css(),
    showInput: false,
    starter: `body {
  background: #f8fafc;
  color: #14213d;
  font-family: Arial, sans-serif;
  padding: 24px;
}

.card {
  border: 2px solid #14b8a6;
  border-radius: 8px;
  padding: 20px;
}

h1 {
  color: #0f766e;
}`,
  },
};

export const serverLanguages = new Set(["python", "java", "cpp"]);
export const previewLanguages = new Set(["html", "css"]);

export const getCssPreview = (code) => `<!doctype html>
<html>
  <head>
    <style>${code}</style>
  </head>
  <body>
    <main class="card">
      <h1>CSS Preview</h1>
      <p>Edit the CSS and run again to see the style output.</p>
      <button>Sample Button</button>
    </main>
  </body>
</html>`;
