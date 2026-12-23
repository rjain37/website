import React, { Component, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { getMDXComponent } from "mdx-bundler/client";
import MDXComponents from "@/markdown/MDXComponents";
import { HoverRefContext } from "@/hooks/useHoverRef";

class RenderBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  render() {
    if (this.state.error) {
      return (
        <p className="text-sm text-red-600 dark:text-red-400">
          Preview failed to render: {this.state.error}
        </p>
      );
    }
    return this.props.children;
  }
}

const DEBOUNCE_MS = 500;

export default function MdxPreview({
  title,
  content,
}: {
  title: string;
  content: string;
}) {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [compiling, setCompiling] = useState(false);
  const hoverRef = useRef<HTMLDivElement | null>(null);

  // Recompile shortly after the author stops typing; keep showing the last
  // good render while the current text is invalid.
  useEffect(() => {
    if (!content.trim()) {
      setCode(null);
      setError(null);
      setCompiling(false);
      return;
    }
    const controller = new AbortController();
    setCompiling(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/preview-mdx", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
          signal: controller.signal,
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) {
          setCode(body.code);
          setError(null);
        } else {
          setError(body.error || `Preview failed (${res.status})`);
        }
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        setError("Could not reach the preview service");
      } finally {
        if (!controller.signal.aborted) setCompiling(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [content]);

  const Content = useMemo(() => (code ? getMDXComponent(code) : null), [code]);

  return (
    <HoverRefContext.Provider value={hoverRef}>
      <div className="mb-1 flex items-center justify-between text-sm text-gray-700 dark:text-gray-300">
        <span className="font-medium">Preview</span>
        <span className="text-xs text-gray-500">
          {compiling ? "Updating…" : "Live"}
        </span>
      </div>
      {error && (
        <pre className="mb-2 max-h-32 overflow-auto whitespace-pre-wrap rounded-md bg-red-50 p-3 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
          {error}
        </pre>
      )}
      <div className="max-h-[75vh] overflow-auto rounded-md border border-gray-300 bg-white p-6 dark:border-gray-600 dark:bg-dark-900">
        {title && (
          <h1 className="mb-6 text-center text-4xl font-bold text-primary-900 dark:text-primary-400">
            {title}
          </h1>
        )}
        {Content ? (
          <div className="prose !max-w-none prose-code:before:content-none prose-code:after:content-none dark:prose-invert dark:prose-dark">
            <RenderBoundary key={code}>
              {/* @ts-ignore */}
              <Content components={MDXComponents} />
            </RenderBoundary>
          </div>
        ) : (
          !error && (
            <p className="text-sm text-gray-500">
              Start writing and the rendered post will show up here.
            </p>
          )
        )}
        <div id="hover-portal" ref={hoverRef}></div>
      </div>
    </HoverRefContext.Provider>
  );
}
