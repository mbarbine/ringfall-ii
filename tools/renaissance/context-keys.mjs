import {extraKeys,migrateBindings} from '../../src/input.js';

export const actionKeys=Object.freeze(Object.fromEntries(Object.entries({...extraKeys,...migrateBindings()})
  .map(([key,act])=>[act,key])));
