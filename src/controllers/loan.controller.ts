import { Request, Response } from 'express';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { ICreateLoanRequestDTO } from '../dtos/loan.dto';
import { DomainError } from '../errors/domain.error';
import { loanService } from '../container';

const getAuthenticatedUser = (user: AuthenticatedUser | undefined): AuthenticatedUser => {
  if (!user) {
    throw new DomainError('UNAUTHORIZED', 'Debes iniciar sesión para continuar.');
  }
  return user;
};

export class LoanController {
  public static createLoan = async (
    req: Request<Record<string, string>, unknown, ICreateLoanRequestDTO>,
    res: Response
  ): Promise<void> => {
    const user = getAuthenticatedUser(req.user);
    const loan = await loanService.createLoan({
      ...req.body,
      guardaId: user.id
    });
    res.status(201).json({ success: true, data: loan });
  };

  public static getLoansByFilter = async (
    req: Request,
    res: Response
  ): Promise<void> => {
    const user = getAuthenticatedUser(req.user);
    const { roomId } = req.query;
    if (roomId !== undefined && typeof roomId !== 'string') {
      throw new DomainError(
        'VALIDATION_ERROR',
        'El filtro roomId debe ser un UUID válido.'
      );
    }

    const loans = await loanService.getLoans({
      roomId,
      ...(user.rol === 'INSTRUCTOR' ? { instructorId: user.id } : {}),
      ...(user.rol === 'GUARDA' ? { guardaId: user.id } : {})
    });
    res.status(200).json({ success: true, data: loans });
  };

  public static getLoanById = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<void> => {
    const user = getAuthenticatedUser(req.user);
    const ownership =
      user.rol === 'INSTRUCTOR'
        ? { instructorId: user.id }
        : user.rol === 'GUARDA'
          ? { guardaId: user.id }
          : {};
    const loan = await loanService.getLoanDetail(req.params.id, ownership);
    res.status(200).json({ success: true, data: loan });
  };

  public static acceptLoanInventory = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<void> => {
    const user = getAuthenticatedUser(req.user);
    const loan = await loanService.acceptLoan(req.params.id, user.id);
    res.status(200).json({ success: true, data: loan });
  };
}
