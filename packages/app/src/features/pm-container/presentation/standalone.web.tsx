import { useStableEvent } from "@/hooks/use-stable-event";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { useFetchQuery } from "@/data/query";
import { Film, LayoutDashboard, Layers } from "lucide-react";
import { parseTarget, projectDirectory, projectPath } from "./catalog";
import { ProjectStage } from "./stage.web";

const gateway = document.querySelector<HTMLMetaElement>('meta[name="pm-origin"]')!.content;
const target = parseTarget(location.pathname + location.search);
const login = `${gateway}/pm/`;
const scheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
function Picker() {
  const [client] = useState(() => new QueryClient());
  const projects = useFetchQuery(
    {
      dataShape: "value",
      staleTimeMs: 0,
      queryKey: ["presentation-directory"],
      queryFn: ({ signal }) => projectDirectory(signal),
      retry: false,
      refetchInterval: 30000,
      gcTime: 0,
    },
    client,
  );
  const retry = useStableEvent(() => void projects.refetch());
  return (
    <main className="ds-picker" data-scheme={scheme}>
      <Layers />
      <h1>项目展示空间</h1>
      <p>选择一个有读取权限的项目，从成果核对或故事讲解开始。</p>
      {projects.isError && (
        <section>
          <strong>请先登录本机 PM，然后返回这里重新读取。</strong>
          <a className="ds-primary" href={login} target="_blank" rel="noreferrer">
            登录 PM
          </a>
          <button type="button" onClick={retry}>
            重新读取
          </button>
        </section>
      )}
      {projects.isPending && <p>正在读取授权项目…</p>}
      {projects.isSuccess &&
        projects.data.map((p) => (
          <section key={p.path}>
            <strong>{p.label}</strong>
            <a href={`${p.path}/workbench`}>
              <LayoutDashboard />
              工作台
            </a>
            <a href={`${p.path}/story`}>
              <Film />
              故事板
            </a>
          </section>
        ))}
      {projects.isSuccess && !projects.data.length && <p>当前账号没有可用的项目。</p>}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  target ? (
    <ProjectStage
      target={target}
      scheme={scheme}
      onExit={() => location.assign("/")}
      onOpen={(path) => {
        if (path.startsWith(`${projectPath(target)}/`))
          window.open(gateway + path, "_blank", "noopener,noreferrer");
      }}
      login={login}
    />
  ) : (
    <Picker />
  ),
);
