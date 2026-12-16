import { chromeDeBureau } from '../src/lib/platform/electron';

// Les tests qui utilisent des services du bureau installent leur propre double.
Reflect.set(globalThis, 'chrome', chromeDeBureau({}, 'studio://app'));
