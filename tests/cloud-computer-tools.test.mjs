// THE CLOUD COMPUTER USE TOOL GROUP: a cloud model may drive the desktop,
// through the PRODUCT'S OWN BUS, under the SAME gates as the local model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPUTER_TOOLS, computerToolFor, isComputerTool } from '../src/harness/computer-tools.mjs';

test('the computer tool group is offered to the model with its own argument schema', () => {
  const click = computerToolFor('computer_click');
  assert.ok(click, 'computer_click must be offered');
  assert.equal(click.capability_class, 'write-process');
  assert.equal(click.execution, 'local');
  assert.equal(click.binding.kind, 'capability');
  assert.equal(click.binding.name, 'computer_click');
  const props = click.arguments && click.arguments.properties ? click.arguments.properties : {};
  assert.ok(props.x && props.y, 'the model must see the real argument names');
});

test('a class-0 computer read is a read tool and a class-1 action is an action tool', () => {
  assert.equal(computerToolFor('computer_desktop_state').capability_class, 'observe');
  assert.equal(computerToolFor('computer_app_list').capability_class, 'observe');
  assert.equal(computerToolFor('computer_type').capability_class, 'write-process');
  assert.equal(computerToolFor('computer_key').capability_class, 'write-process');
});

test('every computer tool binds to the product bus by its own capability name', () => {
  assert.ok(COMPUTER_TOOLS.length >= 8);
  for (const tool of COMPUTER_TOOLS) {
    assert.equal(tool.binding.kind, 'capability', tool.id + ' must bind to the capability bus');
    assert.equal(tool.binding.name, tool.id);
    assert.ok(tool.description, tool.id + ' must carry a description');
  }
});

test('an unknown computer tool is not invented', () => {
  assert.equal(computerToolFor('computer_launch_missiles'), null);
  assert.equal(isComputerTool('file_write'), false);
});
