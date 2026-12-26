import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import schema from '../src/graphql/schema.js';
import { resources } from '../src/services/adminResources.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const fieldsOf = type => Object.keys(schema.getType(type).getFields());

test('no print funding operation is left in the schema', () => {
  const operations = [...fieldsOf('Query'), ...fieldsOf('Mutation')];
  expect(operations.filter(name => /funding|campaign|tariff|refund|preorder|transaction|backer|initializePayment|printApplication|printOverview|printPayment|printOrder|printCheckout|printInterest|printMaintenance/i.test(name))).toEqual([]);
});

test('no print funding type is left in the schema', () => {
  const types = Object.keys(schema.getTypeMap());
  expect(types.filter(name => /Funding|Campaign|Tariff|Refund|PreOrder|Transaction|PrintConfig|PrintApplication|PrintVersion|PrintAudit|AdminRevenue/.test(name))).toEqual([]);
});

test('books, users and settings no longer carry funding fields', () => {
  for (const name of ['fundingTarget', 'currentFunding', 'backerCount', 'printConfig', 'fundingSummary', 'editLocked']) expect(fieldsOf('Book')).not.toContain(name);
  for (const name of ['donations', 'isPremium']) expect(fieldsOf('User')).not.toContain(name);
  expect(fieldsOf('AuthorSubscription')).not.toContain('campaign');
  expect(fieldsOf('MobileAppConfig')).not.toContain('fundingEnabled');
  expect(fieldsOf('AdminOverview')).not.toEqual(expect.arrayContaining(['revenue']));
  expect(schema.getType('BookSort').getValues().map(value => value.name)).toEqual(['NEWEST', 'OLDEST', 'UPDATED', 'POPULAR']);
  expect([...resources.keys()]).not.toContain('Transaction');
});

test('the publication mutation takes only the book and its new status', () => {
  expect(schema.getMutationType().getFields().updateBookStatus.args.map(arg => arg.name)).toEqual(['bookId', 'status']);
});

test('the printed book catalog is untouched', () => {
  expect(fieldsOf('Query')).toEqual(expect.arrayContaining(['getPrintedBooks']));
  expect(existsSync(join(root, 'src/services/printedBookService.js'))).toBe(true);
});

test('no server source reads the settings of the removed system', () => {
  const files = readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true }).filter(entry => entry.isFile() && entry.name.endsWith('.js'));
  const found = files.map(entry => join(entry.parentPath, entry.name)).concat(join(root, 'index.js'))
    .filter(path => /PRINT_SYSTEM_ENABLED|PRINT_PAYMENTS_MODE|PRINT_SANDBOX_WEBHOOK_SECRET|PRINT_ADDRESS_ENCRYPTION_KEY|BETIK_ISOLATED_PRINT_SANDBOX|MOBILE_FUNDING_ENABLED/.test(readFileSync(path, 'utf8')));
  expect(found).toEqual([]);
});
