import { sql } from '@/lib/db';
import type { Subscription } from '@/lib/subscriptions/shared';

function subscriptionColumns() {
  return sql`
    id, name, provider, category,
    amount_eur::float8 AS amount_eur,
    billing_cycle, owner, shared_with, status,
    renewal_date::text AS renewal_date,
    notice_days, auto_renew, manage_url, notes, created_at
  `;
}

export async function findSubscriptions(): Promise<Subscription[]> {
  return sql<Subscription[]>`
    SELECT ${subscriptionColumns()}
    FROM subscriptions
    ORDER BY created_at DESC, name ASC
  `;
}

export async function findSubscription(id: string): Promise<Subscription | null> {
  const [row] = await sql<Subscription[]>`
    SELECT ${subscriptionColumns()}
    FROM subscriptions
    WHERE id = ${id}
  `;
  return row ?? null;
}
