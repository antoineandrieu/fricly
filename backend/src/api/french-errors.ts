import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  UnauthorizedException,
  ValidationError,
} from '@nestjs/common';

/** Turns class-validator failures into the same French a person already reads in the app. */
export function frenchValidationException(errors: ValidationError[]): BadRequestException {
  const lines = [...new Set(flatten(errors).map(sentence))];
  return new BadRequestException(lines.join(' ') || 'Cette information est invalide.');
}

function flatten(errors: ValidationError[], out: Array<{ property: string; constraint: string }> = []) {
  for (const error of errors) {
    for (const key of Object.keys(error.constraints ?? {})) out.push({ property: error.property, constraint: key });
    if (error.children?.length) flatten(error.children, out);
  }
  return out;
}

function sentence(item: { property: string; constraint: string }): string {
  const { property, constraint } = item;
  if (property === 'email' || constraint === 'isEmail') return "L'e-mail est invalide.";
  if (property === 'password') return 'Le mot de passe est obligatoire.';
  if (property === 'name') return 'Le nom est obligatoire.';
  if (property === 'role') return 'Le rôle est invalide.';
  if (constraint === 'isDateString' || property === 'date' || property === 'anchorDate' || property === 'endDate' || property === 'valuedAt') {
    return 'La date est invalide.';
  }
  if (constraint === 'isUuid') return "L'identifiant est invalide.";
  if (constraint === 'isIn') return "Cette valeur n'est pas acceptée.";
  if (constraint === 'min' || constraint === 'max' || constraint === 'isNumber' || constraint === 'isInt') return 'Le nombre est invalide.';
  if (constraint === 'maxLength') return 'Ce champ est trop long.';
  if (constraint === 'isNotEmpty' || constraint === 'minLength') return 'Ce champ est obligatoire.';
  return 'Cette information est invalide.';
}

/** Passport's default 401 is the English word "Unauthorized". Login keeps its own sentence. */
@Catch(UnauthorizedException)
export class SessionExceptionFilter implements ExceptionFilter {
  catch(exception: UnauthorizedException, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    const body = exception.getResponse();
    const message = typeof body === 'object' && body && 'message' in body
      ? (body as { message: string | string[] }).message
      : body;
    const text = message === 'Unauthorized'
      ? 'Session invalide. Reconnectez-vous.'
      : Array.isArray(message) ? message.join(' ') : String(message);
    response.status(401).json({ statusCode: 401, message: text });
  }
}
