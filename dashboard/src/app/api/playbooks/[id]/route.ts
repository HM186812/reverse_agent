import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const playbookId = Number(id);
    if (!Number.isInteger(playbookId) || playbookId <= 0) {
      return NextResponse.json({ error: "Invalid playbook ID" }, { status: 400 });
    }

    const body = (await request.json()) as {
      active?: boolean;
      rule_body?: string;
      title?: string;
      confidence?: number;
    };

    const updates: string[] = [];
    const params: unknown[] = [];

    if (typeof body.active === "boolean") {
      params.push(body.active);
      updates.push(`active = $${params.length}`);
    }
    if (typeof body.rule_body === "string") {
      params.push(body.rule_body.trim());
      updates.push(`rule_body = $${params.length}`);
    }
    if (typeof body.title === "string" && body.title.trim()) {
      params.push(body.title.trim());
      updates.push(`title = $${params.length}`);
    }
    if (typeof body.confidence === "number" && body.confidence >= 0 && body.confidence <= 1) {
      params.push(body.confidence);
      updates.push(`confidence = $${params.length}`);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
    }

    updates.push(`updated_at = NOW()`);
    params.push(playbookId);

    const res = await query(
      `UPDATE playbooks
       SET ${updates.join(", ")}
       WHERE id = $${params.length}
       RETURNING id, domain, rule_type, title, rule_body, confidence, active, updated_at`,
      params
    );

    if (res.rowCount === 0) {
      return NextResponse.json({ error: "Playbook not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, playbook: res.rows[0] });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update playbook";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
