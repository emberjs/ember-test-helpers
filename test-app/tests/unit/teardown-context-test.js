import { module, test } from 'qunit';
import Service from '@ember/service';
import {
  getContext,
  setupContext,
  teardownContext,
  getSettledState,
  settled,
  isSettled,
} from '@ember/test-helpers';
import { setResolverRegistry } from '../helpers/resolver';
import hasEmberVersion from '@ember/test-helpers/has-ember-version';
import { isTesting } from '@ember/debug';
import { isDestroyed, isDestroying } from '@ember/destroyable';

import hasjQuery from '../helpers/has-jquery';
import ajax from '../helpers/ajax';
import Pretender from 'pretender';
import setupManualTestWaiter from '../helpers/manual-test-waiter';

module('teardownContext', function (hooks) {
  if (!hasEmberVersion(2, 4)) {
    return;
  }

  setupManualTestWaiter(hooks);

  let context;
  hooks.beforeEach(function () {
    this.pretender = new Pretender();
    setResolverRegistry({
      'service:foo': class extends Service {
        isFoo = true;
      },
    });
    context = {};
    return setupContext(context);
  });

  hooks.afterEach(function () {
    this.pretender.shutdown();
  });

  test('it destroys any instances created', async function (assert) {
    let instance = context.owner.lookup('service:foo');
    assert.notOk(isDestroyed(instance), 'precond - not destroyed');
    assert.notOk(isDestroying(instance), 'precond - not destroying');

    await teardownContext(context);

    assert.ok(isDestroyed(instance), 'destroyed');
    assert.ok(isDestroying(instance), 'destroying');
  });

  test('it sets isTesting() to false', async function (assert) {
    assert.ok(isTesting(), 'precond - isTesting() is truthy');

    await teardownContext(context);

    assert.notOk(isTesting(), 'isTesting() is falsey after teardown');
  });

  test('it unsets the context', async function (assert) {
    assert.strictEqual(getContext(), context, 'precond');

    await teardownContext(context);

    assert.strictEqual(getContext(), undefined, 'context is unset');
  });

  test('the owner is destroyed', async function (assert) {
    await teardownContext(context);

    assert.ok(context.owner.isDestroyed);
  });

  test('the context is not destroyed', async function (assert) {
    await teardownContext(context);

    assert.ok(context.owner.isDestroyed);
    assert.notOk(context.isDestroyed);
  });

  test('the application instance is destroyed and unwatched', async function (assert) {
    let instance = context.owner.lookup('-application-instance:main');
    await teardownContext(context);

    assert.equal(instance.isDestroyed, true);
    assert.equal(
      instance.application._applicationInstances.has(instance),
      false
    );
  });

  if (hasjQuery()) {
    test('out of balance xhr semaphores are cleaned up on teardown', async function (assert) {
      this.pretender.unhandledRequest = function (/* verb, path, request */) {
        throw new Error(
          `Synchronous error from Pretender.prototype.unhandledRequest`
        );
      };

      ajax('/some/totally/invalid/url');

      await teardownContext(context);

      let state = getSettledState();
      assert.equal(
        state.hasPendingRequests,
        false,
        'hasPendingRequests is false'
      );
      assert.equal(state.pendingRequestCount, 0, 'pendingRequestCount is 0');
    });
  }

  test('can opt out of waiting for settledness', async function (assert) {
    this.shouldWait = true;

    assert.equal(isSettled(), false, 'should not be settled');

    await teardownContext(context, { waitForSettled: false });

    assert.equal(isSettled(), false, 'should not be settled');

    this.shouldWait = false;
    await settled();

    assert.equal(isSettled(), true, 'should be settled');
  });
});
