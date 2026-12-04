import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import {
  createSqlLanguage,
  sqlEditorExtensions,
} from '~/components/base/code-editor/extensions/sqlLanguageSupport';
import { resolveHighlightDialect } from '~/components/base/code-editor/states/sqlParserConfig';
import { DatabaseClientType } from '~/core/constants/database-client-type';

describe('createSqlLanguage', () => {
  it('uses the highlight dialect of the database type', () => {
    expect(
      createSqlLanguage({ dbType: DatabaseClientType.MYSQL }).language
    ).toBe(resolveHighlightDialect(DatabaseClientType.MYSQL).language);
  });
});

describe('sqlEditorExtensions', () => {
  it('gives the editor SQL completion sources', () => {
    const state = EditorState.create({
      doc: 'SEL',
      extensions: sqlEditorExtensions({ dbType: DatabaseClientType.POSTGRES }),
    });

    expect(state.languageDataAt('autocomplete', 3).length).toBeGreaterThan(0);
  });
});
