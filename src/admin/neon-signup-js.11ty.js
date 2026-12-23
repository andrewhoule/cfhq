import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const scripts = ["neon-signup", "neon-client"];

export default class NeonSignupScript {
  data() {
    return {
      scripts,
      pagination: { data: "scripts", size: 1, alias: "script" },
      permalink: ({ script }) => `/admin/js/${script}.bundle.js`,
      eleventyExcludeFromCollections: true,
    };
  }

  async render({ script }) {
    const entryPoint = fileURLToPath(new URL(`./js/${script}.js`, import.meta.url));
    const { outputFiles } = await build({
      entryPoints: [entryPoint],
      bundle: true,
      external: ["/admin/js/neon-client.bundle.js"],
      format: "esm",
      write: false,
      minify: true,
    });
    return outputFiles[0].text;
  }
}
