import { Request, Response, NextFunction } from 'express';
import { ICreateLoanRequestDTO } from '../dtos/loan.dto';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID_PATTERN.test(value);

const isCreateLoanDTO = (value: unknown): value is ICreateLoanRequestDTO => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const loan = value as Record<string, unknown>;
  const allowedFields = new Set(['roomId', 'instructorId', 'numeroPc']);
  return (
    Object.keys(loan).every((key) => allowedFields.has(key)) &&
    isUuid(loan.roomId) &&
    isUuid(loan.instructorId) &&
    typeof loan.numeroPc === 'number' &&
    Number.isInteger(loan.numeroPc)
  );
};

export const validateLoanPayload = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const body: unknown = req.body;
  if (!isCreateLoanDTO(body)) {
    res.status(400).json({
      success: false,
      error: 'Datos del préstamo inválidos.'
    });
    return;
  }
  next();
};

const MAX_POSTGRES_BIGINT = '9223372036854775807';

export const validateLoanIdParameter = (
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction
): void => {
  const { id } = req.params;
  if (
    !/^[1-9]\d*$/.test(id) ||
    (id.length === MAX_POSTGRES_BIGINT.length && id > MAX_POSTGRES_BIGINT) ||
    id.length > MAX_POSTGRES_BIGINT.length
  ) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El identificador del préstamo debe ser un BIGINT positivo válido.'
    });
    return;
  }
  next();
};

export const validateLoanSearchQuery = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const { roomId } = req.query;
  if (roomId !== undefined && !isUuid(roomId)) {
    res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'El filtro roomId debe ser un UUID válido.'
    });
    return;
  }
  next();
};