import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { arrayUnion, doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const FID = 'fam1';
const CODE = 'ABC234';
const member = (uid: string) => ({ id: uid, name: uid, color: '#000', uid, quotas: { sport: 2, stretch: 1 } });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-regles',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'families', FID), { name: 'F', joinCode: CODE, memberUids: ['papa'], members: { papa: member('papa') } });
    await setDoc(doc(db, 'families', FID, 'recipes', 'r1'), { name: 'Pâtes' });
    await setDoc(doc(db, 'invites', CODE), { familyId: FID });
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();

describe('règles Firestore', () => {
  it('un membre lit et écrit les données de sa famille', async () => {
    const db = as('papa');
    await assertSucceeds(getDoc(doc(db, 'families', FID)));
    await assertSucceeds(getDocs(collection(db, 'families', FID, 'recipes')));
    await assertSucceeds(setDoc(doc(db, 'families', FID, 'shopping', 'lait--ml'), { name: 'Lait', refs: 1 }));
  });

  it('une personne extérieure ne voit et ne modifie rien', async () => {
    const db = as('intrus');
    await assertFails(getDoc(doc(db, 'families', FID)));
    await assertFails(getDocs(collection(db, 'families', FID, 'recipes')));
    await assertFails(setDoc(doc(db, 'families', FID, 'shopping', 'x'), { name: 'X' }));
    await assertFails(deleteDoc(doc(db, 'families', FID, 'recipes', 'r1')));
    await assertFails(updateDoc(doc(db, 'families', FID), { name: 'Piratée' }));
  });

  it('sans connexion, tout est refusé', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'families', FID)));
    await assertFails(getDoc(doc(db, 'invites', CODE)));
  });

  it('rejoindre exige le bon code et ne permet que de s’ajouter soi-même', async () => {
    const db = as('maman');
    const ref = doc(db, 'families', FID);
    await assertFails(updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), joinWith: 'ZZZZZZ' }));
    await assertFails(updateDoc(ref, { memberUids: arrayUnion('maman', 'copain'), 'members.maman': member('maman'), joinWith: CODE }));
    await assertFails(
      updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), 'members.papa': member('maman'), joinWith: CODE }),
    );
    await assertFails(updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), joinWith: CODE, name: 'Autre' }));
    await assertSucceeds(updateDoc(ref, { memberUids: arrayUnion('maman'), 'members.maman': member('maman'), joinWith: CODE }));
    await assertSucceeds(getDocs(collection(db, 'families', FID, 'recipes')));
  });

  it('les codes se lisent un par un mais ne se listent pas', async () => {
    const db = as('maman');
    await assertSucceeds(getDoc(doc(db, 'invites', CODE)));
    await assertFails(getDocs(collection(db, 'invites')));
    await assertFails(setDoc(doc(db, 'invites', 'NEW234'), { familyId: FID }));
    await assertSucceeds(setDoc(doc(as('papa'), 'invites', 'NEW234'), { familyId: FID }));
  });

  it('on ne crée une famille qu’en s’y mettant seul', async () => {
    const db = as('maman');
    await assertSucceeds(setDoc(doc(db, 'families', 'fam2'), { name: 'M', joinCode: 'QQQ234', memberUids: ['maman'], members: {} }));
    await assertFails(setDoc(doc(db, 'families', 'fam3'), { name: 'M', joinCode: 'QQQ235', memberUids: ['maman', 'papa'], members: {} }));
  });

  it('chacun ne lit que son propre profil', async () => {
    await assertSucceeds(setDoc(doc(as('papa'), 'users', 'papa'), { familyId: FID }));
    await assertFails(getDoc(doc(as('maman'), 'users', 'papa')));
  });
});
