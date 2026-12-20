import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { loadAllRoles } from "@/lib/roles";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const roles = await loadAllRoles();
    return NextResponse.json({ roles });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load roles";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      role_id?: string;
      status?: "shadow" | "active" | "deprecated";
    };

    const roleId = body.role_id?.trim();
    const status = body.status;

    if (!roleId || !status || !["shadow", "active", "deprecated"].includes(status)) {
      return NextResponse.json(
        { error: "Valid role_id and status ('shadow' | 'active' | 'deprecated') are required." },
        { status: 400 }
      );
    }

    const roles = await loadAllRoles();
    const target = roles.find((r) => r.role_id === roleId);
    if (!target) {
      return NextResponse.json({ error: `Role "${roleId}" not found.` }, { status: 404 });
    }

    await query(
      `INSERT INTO role_registry (role_id, domain, yaml_path, created_by, status, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (role_id)
       DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()`,
      [target.role_id, target.domain, target.yamlPath, target.created_by, status]
    );

    const updatedRoles = await loadAllRoles();
    return NextResponse.json({
      ok: true,
      role: updatedRoles.find((r) => r.role_id === roleId),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update role status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
