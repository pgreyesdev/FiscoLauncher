import path from "node:path";

/** Rutas dentro de la carpeta del launcher (equivalente a .minecraft). */
export class GamePaths {
  constructor(public readonly root: string) {}
  get versions() { return path.join(this.root, "versions"); }
  get libraries() { return path.join(this.root, "libraries"); }
  get assets() { return path.join(this.root, "assets"); }
  get mods() { return path.join(this.root, "mods"); }
  get runtimes() { return path.join(this.root, "runtime"); }
  get installers() { return path.join(this.root, "installers"); }
  get logs() { return path.join(this.root, "logs"); }
  versionDir(id: string) { return path.join(this.versions, id); }
  versionJson(id: string) { return path.join(this.versionDir(id), `${id}.json`); }
  versionJar(id: string) { return path.join(this.versionDir(id), `${id}.jar`); }
  natives(id: string) { return path.join(this.versionDir(id), "natives"); }
}

/** Convierte "grupo:artefacto:versión[:clasificador]" en una ruta Maven. */
export function mavenPath(name: string): string {
  const [coords, ext = "jar"] = name.split("@");
  const [group, artifact, version, classifier] = coords.split(":");
  const file = `${artifact}-${version}${classifier ? "-" + classifier : ""}.${ext}`;
  return path.join(...group.split("."), artifact, version, file);
}
