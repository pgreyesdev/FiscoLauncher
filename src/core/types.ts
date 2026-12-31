import type { Rule } from "./rules";

export interface Artifact {
  path?: string;
  sha1: string;
  size: number;
  url: string;
}

export interface Library {
  name: string;
  downloads?: { artifact?: Artifact };
  url?: string;
  rules?: Rule[];
}

export type Argument = string | { rules?: Rule[]; value: string | string[] };

export interface VersionJson {
  id: string;
  type: string;
  inheritsFrom?: string;
  mainClass: string;
  assets?: string;
  assetIndex?: { id: string; sha1: string; size: number; url: string };
  downloads?: { client?: Artifact };
  libraries: Library[];
  arguments?: { game?: Argument[]; jvm?: Argument[] };
  javaVersion?: { component: string; majorVersion: number };
  logging?: { client?: { argument: string; file: { id: string; sha1: string; size: number; url: string } } };
}
