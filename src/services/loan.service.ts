import { ICreateLoanDTO } from '../dtos/loan.dto';
import { DomainError } from '../errors/domain.error';
import {
  Loan,
  LoanFilters,
  LoanOwnership,
  LoanRepository
} from '../repositories/loan.repository';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_POSTGRES_BIGINT = 9_223_372_036_854_775_807n;

export class LoanService {
  constructor(private readonly loanRepository: LoanRepository) {}

  public async createLoan(input: ICreateLoanDTO): Promise<Loan> {
    if (!(await this.loanRepository.isActiveInstructor(input.instructorId))) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'El instructor seleccionado no existe o no está activo.'
      );
    }

    return this.loanRepository.create({
      roomId: input.roomId.toLowerCase(),
      instructorId: input.instructorId.toLowerCase(),
      guardaId: input.guardaId.toLowerCase(),
      numeroPc: input.numeroPc
    });
  }

  public async getLoans(filters: LoanFilters = {}): Promise<Loan[]> {
    if (filters.roomId !== undefined && !UUID_PATTERN.test(filters.roomId)) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'El filtro roomId debe ser un UUID válido.'
      );
    }

    return this.loanRepository.findAll({
      roomId: filters.roomId?.toLowerCase(),
      instructorId: filters.instructorId,
      guardaId: filters.guardaId
    });
  }

  public async getLoanDetail(id: string, ownership: LoanOwnership = {}): Promise<Loan> {
    this.validateId(id);
    const loan = await this.loanRepository.findById(id);
    if (!loan) {
      throw new DomainError(
        'NOT_FOUND',
        `No existe un préstamo con identificador ${id}.`
      );
    }
    if (
      (ownership.instructorId !== undefined &&
        loan.instructorId !== ownership.instructorId) ||
      (ownership.guardaId !== undefined && loan.guardaId !== ownership.guardaId)
    ) {
      throw new DomainError(
        'FORBIDDEN',
        'No tienes permiso para consultar este préstamo.'
      );
    }
    return loan;
  }

  public async acceptLoan(id: string, instructorId: string): Promise<Loan> {
    await this.getLoanDetail(id, { instructorId });

    const updatedLoan = await this.loanRepository.updateStatus(
      id,
      'PENDIENTE_APROBACION',
      'APROBADO_Y_FIRMADO'
    );
    if (updatedLoan) {
      return updatedLoan;
    }

    const currentLoan = await this.loanRepository.findById(id);
    if (!currentLoan) {
      throw new DomainError(
        'NOT_FOUND',
        `No existe un préstamo con identificador ${id}.`
      );
    }
    if (currentLoan.instructorId !== instructorId) {
      throw new DomainError(
        'FORBIDDEN',
        'No tienes permiso para aceptar este préstamo.'
      );
    }

    throw new DomainError(
      'CONFLICT',
      'El préstamo ya fue aceptado y no puede aceptarse nuevamente.'
    );
  }

  private validateId(id: string): void {
    if (!/^[1-9]\d*$/.test(id) || BigInt(id) > MAX_POSTGRES_BIGINT) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'El identificador del préstamo debe ser un entero positivo.'
      );
    }
  }
}
