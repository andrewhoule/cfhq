import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const entryPoint = fileURLToPath(new URL("./js/neon-signup.js", import.meta.url));

export default class NeonSignupScript {
  data() {
    return { permalink: "/admin/js/neon-signup.bundle.js", eleventyExcludeFromCollections: true };
  }

  async render() {
    const { outputFiles } = await build({
      entryPoints: [entryPoint],
      bundle: true,
      format: "esm",
      write: false,
      minify: true,
    });
    return outputFiles[0].text;
  }
}
