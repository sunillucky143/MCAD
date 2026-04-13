/**
 * Weldments Engine — Doc 02 §8.1
 *
 * Manages structural weldment assemblies: profile sweeps along paths,
 * trim/extend at joints, weld bead annotations, and cut list generation.
 */

import type { IModule, ModuleConfig, HealthStatus } from '@mcp-cad/shared-types';
import type {
  ProfileDefinition,
  StructuralMember,
  TrimType,
  TrimDef,
  WeldBead,
  WeldType,
  WeldmentAssembly,
  CutListEntry,
  Point3D,
} from './types';
import { STANDARD_PROFILES } from './profiles';

/**
 * Injectable kernel — sweeps a profile along a path, returns shape handle.
 */
export interface WeldmentKernel {
  /** Sweep a structural profile along a straight line path. */
  sweepProfile(
    profileId: string,
    start: Point3D,
    end: Point3D,
    profileDef: ProfileDefinition,
  ): Promise<string>;

  /** Trim a member at one end against another member's geometry. */
  trimMember(
    memberHandle: string,
    againstHandle: string,
    trimType: TrimType,
    end: 'start' | 'end',
  ): Promise<string>;
}

let nextId = 1;
function genId(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

function distance(a: Point3D, b: Point3D): number {
  return Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2);
}

export class WeldmentsEngine implements IModule {
  readonly id = 'workbench-weldments';
  readonly version = '0.1.0';
  readonly dependencies = ['geometry-kernel'];

  private assemblies = new Map<string, WeldmentAssembly>();
  private profiles = new Map<string, ProfileDefinition>();
  private kernel: WeldmentKernel;

  constructor(kernel: WeldmentKernel) {
    this.kernel = kernel;
  }

  async initialize(_config: ModuleConfig): Promise<void> {
    this.assemblies.clear();
    this.profiles.clear();
    nextId = 1;
    // Load standard profiles
    for (const p of STANDARD_PROFILES) {
      this.profiles.set(p.id, p);
    }
  }

  async health(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      message: `${this.assemblies.size} assemblies, ${this.profiles.size} profiles`,
      timestamp: new Date().toISOString(),
    };
  }

  async shutdown(): Promise<void> {
    this.assemblies.clear();
    this.profiles.clear();
  }

  // --- Profile Library ---

  /** Get all available profiles. */
  listProfiles(): ProfileDefinition[] {
    return Array.from(this.profiles.values());
  }

  /** Get a profile by ID. */
  getProfile(profileId: string): ProfileDefinition | undefined {
    return this.profiles.get(profileId);
  }

  /** Add a custom profile to the library. */
  addCustomProfile(profile: ProfileDefinition): void {
    this.profiles.set(profile.id, profile);
  }

  // --- Assembly ---

  /** Create a new weldment assembly. */
  createAssembly(): WeldmentAssembly {
    const assembly: WeldmentAssembly = {
      id: genId('weld'),
      members: [],
      welds: [],
      createdAt: new Date().toISOString(),
    };
    this.assemblies.set(assembly.id, assembly);
    return assembly;
  }

  /** Get an assembly by ID. */
  getAssembly(assemblyId: string): WeldmentAssembly | undefined {
    return this.assemblies.get(assemblyId);
  }

  /** List all assemblies. */
  listAssemblies(): WeldmentAssembly[] {
    return Array.from(this.assemblies.values());
  }

  // --- Members ---

  /** Add a structural member (sweep profile along path). */
  async addProfile(
    assemblyId: string,
    profileId: string,
    start: Point3D,
    end: Point3D,
  ): Promise<StructuralMember> {
    const assembly = this.assemblies.get(assemblyId);
    if (!assembly) throw new Error(`No assembly with id ${assemblyId}`);

    const profile = this.profiles.get(profileId);
    if (!profile) throw new Error(`No profile with id ${profileId}`);

    const length = distance(start, end);
    if (length <= 0) throw new Error('Member length must be positive');

    const shapeHandle = await this.kernel.sweepProfile(profileId, start, end, profile);

    const member: StructuralMember = {
      id: genId('member'),
      profileId,
      start,
      end,
      shapeHandle,
      length: Math.round(length * 100) / 100,
      trimStart: null,
      trimEnd: null,
    };
    assembly.members.push(member);
    return member;
  }

  // --- Trim ---

  /** Trim a member at one end against another member. */
  async trimMember(
    assemblyId: string,
    memberId: string,
    againstMemberId: string,
    trimType: TrimType,
    end: 'start' | 'end' = 'end',
  ): Promise<TrimDef> {
    const assembly = this.assemblies.get(assemblyId);
    if (!assembly) throw new Error(`No assembly with id ${assemblyId}`);

    const member = assembly.members.find((m) => m.id === memberId);
    if (!member) throw new Error(`No member with id ${memberId}`);

    const against = assembly.members.find((m) => m.id === againstMemberId);
    if (!against) throw new Error(`No member with id ${againstMemberId}`);

    const newHandle = await this.kernel.trimMember(
      member.shapeHandle,
      against.shapeHandle,
      trimType,
      end,
    );

    const trim: TrimDef = {
      type: trimType,
      againstMemberId,
    };

    member.shapeHandle = newHandle;
    if (end === 'start') {
      member.trimStart = trim;
    } else {
      member.trimEnd = trim;
    }
    return trim;
  }

  // --- Weld Beads ---

  /** Add a weld bead annotation between two members. */
  addWeldBead(
    assemblyId: string,
    memberA: string,
    memberB: string,
    type: WeldType = 'fillet',
    size: number = 5,
    length: number = 0,
  ): WeldBead {
    const assembly = this.assemblies.get(assemblyId);
    if (!assembly) throw new Error(`No assembly with id ${assemblyId}`);

    if (!assembly.members.find((m) => m.id === memberA)) {
      throw new Error(`No member with id ${memberA}`);
    }
    if (!assembly.members.find((m) => m.id === memberB)) {
      throw new Error(`No member with id ${memberB}`);
    }
    if (size <= 0) throw new Error('Weld size must be positive');

    let symbol: string;
    switch (type) {
      case 'fillet':
        symbol = `▽ ${size}`;
        break;
      case 'groove':
        symbol = `V ${size}`;
        break;
      case 'spot':
        symbol = `⊙ ${size}`;
        break;
      case 'plug':
        symbol = `⊕ ${size}`;
        break;
    }

    const weld: WeldBead = {
      id: genId('weld-bead'),
      type,
      memberA,
      memberB,
      size,
      length,
      symbol,
    };
    assembly.welds.push(weld);
    return weld;
  }

  // --- Cut List ---

  /** Generate a cut list for an assembly. */
  generateCutList(assemblyId: string): CutListEntry[] {
    const assembly = this.assemblies.get(assemblyId);
    if (!assembly) throw new Error(`No assembly with id ${assemblyId}`);

    // Group members by profileId + rounded length
    const groups = new Map<string, { profile: ProfileDefinition; members: StructuralMember[] }>();

    for (const member of assembly.members) {
      const profile = this.profiles.get(member.profileId);
      if (!profile) continue;

      const roundedLength = Math.round(member.length * 10) / 10;
      const key = `${member.profileId}|${roundedLength}`;

      if (!groups.has(key)) {
        groups.set(key, { profile, members: [] });
      }
      groups.get(key)!.members.push(member);
    }

    const cutList: CutListEntry[] = [];
    for (const [, { profile, members }] of groups) {
      const length = Math.round(members[0].length * 10) / 10;
      const weightPerPiece = Math.round(profile.weightPerMeter * (length / 1000) * 100) / 100;
      cutList.push({
        profileId: profile.id,
        profileName: profile.name,
        quantity: members.length,
        length,
        totalLength: Math.round(length * members.length * 10) / 10,
        weightPerPiece,
        totalWeight: Math.round(weightPerPiece * members.length * 100) / 100,
      });
    }

    // Sort by profile name, then length
    cutList.sort((a, b) => a.profileName.localeCompare(b.profileName) || a.length - b.length);
    return cutList;
  }
}
