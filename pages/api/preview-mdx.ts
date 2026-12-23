import { NextApiRequest, NextApiResponse } from "next";
import path from "path";
import { getServerSession } from "next-auth/next";
import { bundleMDX } from "mdx-bundler";
import remarkGfm from "remark-gfm";
import remarkDirective from "remark-directive";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeMeta from "@/utils/rehype/meta";
import remarkFootnotes from "@/utils/remark/footnotes";
import { authOptions } from "./auth/[...nextauth]";

// Compiles draft MDX with the same plugins the published post page uses
// (Firebase-post configuration), so the editor preview matches the live render.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  const session = await getServerSession(req, res, authOptions);
  if (!session) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { content } = req.body ?? {};
  if (typeof content !== "string") {
    return res.status(400).json({ error: "Missing content" });
  }

  // https://github.com/kentcdodds/mdx-bundler#nextjs-esbuild-enoent
  process.env.ESBUILD_BINARY_PATH = path.join(
    process.cwd(),
    "node_modules",
    "esbuild",
    "bin",
    "esbuild"
  );

  try {
    const { code } = await bundleMDX({
      source: content,
      cwd: process.cwd(),
      mdxOptions(options) {
        options.remarkPlugins = [
          ...(options.remarkPlugins ?? []),
          remarkMath,
          remarkGfm,
          remarkDirective,
          remarkFootnotes,
        ] as any[];
        options.rehypePlugins = [
          ...(options.rehypePlugins ?? []),
          rehypeKatex,
          rehypeMeta,
        ] as any[];
        return options;
      },
    });
    return res.status(200).json({ code });
  } catch (error: any) {
    // MDX is often invalid mid-typing; report it instead of failing the request
    const message = String(error?.errors?.[0]?.text || error?.message || error)
      // eslint-disable-next-line no-control-regex
      .replace(/\u001b\[[0-9;]*m/g, "");
    return res.status(400).json({ error: message });
  }
}
