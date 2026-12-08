import { ValidationError } from '@nestjs/common';
import { frenchValidationException } from './french-errors';

describe('frenchValidationException', () => {
  const error = (property: string, constraint: string): ValidationError => ({
    property,
    constraints: { [constraint]: 'english' },
    children: [],
  });

  it('replaces the English validator text with a sentence a person can read', () => {
    expect(frenchValidationException([error('email', 'isEmail')]).message).toBe("L'e-mail est invalide.");
    expect(frenchValidationException([error('password', 'minLength')]).message).toBe('Le mot de passe est obligatoire.');
    expect(frenchValidationException([error('anchorDate', 'isDateString')]).message).toBe('La date est invalide.');
  });

  it('keeps one sentence when the same field fails twice', () => {
    const exception = frenchValidationException([error('email', 'isEmail'), error('email', 'isString')]);
    expect(exception.message).toBe("L'e-mail est invalide.");
  });
});