import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOL_REGISTRY, listAvailableTools } from '../apps/backend/src/lib/tool-registry.ts'

test('tool registry contains only the tools the runner executes', () => {
  assert.deepEqual(
    TOOL_REGISTRY.map((tool) => tool.name).sort(),
    ['email_read', 'news_read']
  )
})

test('tool names are unique', () => {
  const names = TOOL_REGISTRY.map((t) => t.name)
  assert.equal(new Set(names).size, names.length)
})

test('every tool has complete metadata', () => {
  for (const tool of TOOL_REGISTRY) {
    assert.ok(tool.name.length > 0)
    assert.ok(tool.label.length > 0)
    assert.ok(tool.description.length > 0)
    assert.ok(tool.category.length > 0)
    assert.ok(tool.icon.length > 0)
  }
})

test('gmail tools require gmail OAuth; others do not', () => {
  for (const tool of TOOL_REGISTRY) {
    if (tool.name.startsWith('email_')) {
      assert.equal(tool.requiresOAuth, 'gmail')
    } else {
      assert.equal(tool.requiresOAuth, null)
    }
  }
})

test('listAvailableTools returns the registry', () => {
  assert.equal(listAvailableTools(), TOOL_REGISTRY)
})