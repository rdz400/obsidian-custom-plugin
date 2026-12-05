import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addFileNode, newNodeId } from './canvasjson';

type Canvas = { nodes: Record<string, unknown>[]; edges?: unknown[] };
const parse = (text: string) => JSON.parse(text) as Canvas;

test('addFileNode puts a note at the origin of an empty canvas', () => {
    for (const text of ['', '{}', '{"nodes":[],"edges":[]}']) {
        const data = parse(addFileNode(text, 'a.md', 'id1'));
        assert.deepEqual(data.nodes, [
            { id: 'id1', type: 'file', file: 'a.md', x: 0, y: 0, width: 400, height: 400 },
        ]);
    }
});

test('addFileNode puts a note right of all nodes, level with the topmost', () => {
    const text = JSON.stringify({
        nodes: [
            { id: 'a', type: 'text', text: 'hi', x: -100, y: 50, width: 200, height: 100 },
            { id: 'b', type: 'file', file: 'b.md', x: 300, y: -20, width: 400, height: 400 },
        ],
        edges: [{ id: 'e', fromNode: 'a', toNode: 'b' }],
    });
    const data = parse(addFileNode(text, 'c.md', 'id2'));
    assert.equal(data.nodes.length, 3);
    assert.deepEqual(data.nodes[2], {
        id: 'id2', type: 'file', file: 'c.md', x: 760, y: -20, width: 400, height: 400,
    });
    // The rest of the file is left alone.
    assert.deepEqual(data.edges, [{ id: 'e', fromNode: 'a', toNode: 'b' }]);
    assert.equal(data.nodes[0]?.text, 'hi');
});

test('newNodeId is 16 hex digits', () => {
    assert.match(newNodeId(), /^[0-9a-f]{16}$/);
});
