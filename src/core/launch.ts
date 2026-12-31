import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import path from "node:path";
import type { Profile } from "./auth";
import { activeLibraries, libraryFile } from "./minecraft";
import { GamePaths } from "./paths";
import { rulesAllow } from "./rules";
import type { Argument, VersionJson } from "./types";

export interface LaunchOptions {
  paths: GamePaths;
  version: VersionJson;
  profile: Profile;
  javaPath?: string;
  maxMemoryMb?: number;
  /** "host:puerto" para entrar directamente al servidor al arrancar. */
  server?: string;
  launcherName?: string;
  launcherVersion?: string;
}

function expandArgs(args: Argument[] | undefined, features: Record<string, boolean>): string[] {
  const out: string[] = [];
  for (const a of args ?? []) {
    if (typeof a === "string") out.push(a);
    else if (rulesAllow(a.rules, features)) out.push(...(Array.isArray(a.value) ? a.value : [a.value]));
  }
  return out;
}

export function buildCommand(o: LaunchOptions): { java: string; args: string[] } {
  const { paths, version: v, profile } = o;
  const sep = path.delimiter;

  const seen = new Set<string>();
  const classpath: string[] = [];
  for (const lib of activeLibraries(v)) {
    // Evita duplicados (p. ej. NeoForge y vanilla piden la misma librería en versiones distintas).
    const key = lib.name.split(":").filter((_, i) => i !== 2).join(":");
    if (seen.has(key)) continue;
    seen.add(key);
    classpath.push(libraryFile(paths, lib));
  }
  classpath.push(paths.versionJar(v.id));

  const vars: Record<string, string> = {
    auth_player_name: profile.name,
    auth_uuid: profile.uuid,
    auth_access_token: profile.accessToken,
    auth_xuid: profile.xuid ?? "",
    clientid: "",
    user_type: profile.userType,
    version_name: v.id,
    version_type: v.type,
    game_directory: paths.root,
    assets_root: paths.assets,
    assets_index_name: v.assetIndex?.id ?? v.assets ?? "",
    natives_directory: paths.natives(v.id),
    library_directory: paths.libraries,
    classpath_separator: sep,
    classpath: classpath.join(sep),
    launcher_name: o.launcherName ?? "FiscoLauncher",
    launcher_version: o.launcherVersion ?? "0.1.0",
    quickPlayMultiplayer: o.server ?? "",
  };
  const fill = (s: string) => s.replace(/\$\{(\w+)\}/g, (m, k) => vars[k] ?? m);

  const features = { is_quick_play_multiplayer: !!o.server };
  const jvm = [`-Xmx${o.maxMemoryMb ?? 4096}M`, ...expandArgs(v.arguments?.jvm, features).map(fill)];
  if (v.logging?.client) {
    const file = path.join(paths.assets, "log_configs", v.logging.client.file.id);
    jvm.push(v.logging.client.argument.replace("${path}", file));
  }
  const game = expandArgs(v.arguments?.game, features).map(fill);

  return { java: o.javaPath ?? "java", args: [...jvm, v.mainClass, ...game] };
}

export function launch(o: LaunchOptions, spawnOptions: SpawnOptions = { stdio: "inherit" }): ChildProcess {
  const { java, args } = buildCommand(o);
  return spawn(java, args, { cwd: o.paths.root, ...spawnOptions });
}
