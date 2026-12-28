import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261226145339_phase1_auth_profiles_and_rls.sql'
);

describe('Phase 1 SQL migration security & RLS audit', () => {
  const rawSql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  // Strip single-line SQL comments so assertions strictly audit executable DDL/DCL statements.
  const sql = rawSql
    .split(/\r?\n/)
    .map((line) => line.replace(/--.*$/, ''))
    .join('\n');

  it('enables Row Level Security on profiles and user_settings', () => {
    expect(sql).toMatch(/ALTER TABLE public\.profiles ENABLE ROW LEVEL SECURITY;/);
    expect(sql).toMatch(/ALTER TABLE public\.user_settings ENABLE ROW LEVEL SECURITY;/);
  });

  it('revokes anon privileges and grants authenticated privileges explicitly', () => {
    expect(sql).toMatch(/REVOKE ALL ON public\.profiles FROM anon;/);
    expect(sql).toMatch(/REVOKE ALL ON public\.user_settings FROM anon;/);
    expect(sql).toMatch(/GRANT SELECT, INSERT, UPDATE, DELETE ON public\.profiles TO authenticated;/);
    expect(sql).toMatch(
      /GRANT SELECT, INSERT, UPDATE, DELETE ON public\.user_settings TO authenticated;/
    );
  });

  it('defines explicit per-command TO authenticated policies using cached (SELECT auth.uid())', () => {
    const expectedPolicies = [
      'profiles_select_own',
      'profiles_insert_own',
      'profiles_update_own',
      'profiles_delete_own',
      'user_settings_select_own',
      'user_settings_insert_own',
      'user_settings_update_own',
      'user_settings_delete_own',
    ];

    for (const policyName of expectedPolicies) {
      expect(sql).toContain(`CREATE POLICY "${policyName}"`);
    }

    // Executable SQL must never use deprecated auth.role()
    expect(sql).not.toMatch(/auth\.role\s*\(\s*\)/i);

    // Every auth.uid() reference must use cached subquery pattern
    const uidMatches = sql.match(/auth\.uid\(\)/g) ?? [];
    const cachedMatches = sql.match(/\(SELECT auth\.uid\(\)\)/g) ?? [];
    expect(uidMatches.length).toBeGreaterThanOrEqual(8);
    expect(cachedMatches.length).toBe(uidMatches.length);
  });

  it('enforces both USING and WITH CHECK on UPDATE policies to block user_id reassignment', () => {
    expect(sql).toMatch(
      /CREATE POLICY "profiles_update_own"[\s\S]*?USING \(\(SELECT auth\.uid\(\)\) = user_id\)[\s\S]*?WITH CHECK \(\(SELECT auth\.uid\(\)\) = user_id\);/
    );
    expect(sql).toMatch(
      /CREATE POLICY "user_settings_update_own"[\s\S]*?USING \(\(SELECT auth\.uid\(\)\) = user_id\)[\s\S]*?WITH CHECK \(\(SELECT auth\.uid\(\)\) = user_id\);/
    );
  });

  it('keeps SECURITY DEFINER functions out of public schema and revokes EXECUTE from public roles', () => {
    const functionBlocks = sql.split(/CREATE OR REPLACE FUNCTION\s+/i).slice(1);
    const publicFunctions = functionBlocks.filter((block) => /^public\./i.test(block.trim()));
    expect(publicFunctions.length).toBeGreaterThanOrEqual(2);
    for (const block of publicFunctions) {
      expect(block).not.toMatch(/SECURITY DEFINER/i);
    }

    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.complete_user_onboarding\(/);
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.complete_user_onboarding\([\s\S]*?FROM PUBLIC, anon;/);
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION private\.handle_new_user\(\)/);
    expect(sql).toMatch(
      /REVOKE EXECUTE ON FUNCTION private\.handle_new_user\(\) FROM PUBLIC, anon, authenticated;/
    );
  });
});
