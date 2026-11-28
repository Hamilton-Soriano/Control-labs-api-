import { Prisma, PrismaClient } from '@prisma/client';
import { ICreateLoanDTO } from '../dtos/loan.dto';
import { DomainError } from '../errors/domain.error';
import {
  Loan,
  LoanFilters,
  LoanRepository,
  LoanStatus
} from './loan.repository';

const isLoanStatus = (value: string): value is LoanStatus =>
  value === 'PENDIENTE_APROBACION' || value === 'APROBADO_Y_FIRMADO';

const mapLoan = (loan: {
  id: bigint;
  roomId: string;
  instructorId: string;
  guardaId: string;
  numeroPc: number;
  estado: string;
  createdAt: Date;
  acceptedAt: Date | null;
}): Loan => {
  if (!isLoanStatus(loan.estado)) {
    throw new Error(`Estado de préstamo no reconocido en la base de datos: ${loan.estado}`);
  }

  return {
    id: loan.id.toString(),
    roomId: loan.roomId,
    instructorId: loan.instructorId,
    guardaId: loan.guardaId,
    numeroPc: loan.numeroPc,
    estado: loan.estado,
    createdAt: loan.createdAt.toISOString(),
    acceptedAt: loan.acceptedAt?.toISOString() ?? null
  };
};

const toDomainError = (error: unknown): DomainError | null => {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return null;
  }

  if (error.code === 'P2003' || error.code === 'P2004') {
    return new DomainError(
      'VALIDATION_ERROR',
      'Los datos del préstamo no cumplen las relaciones o restricciones de la base de datos.'
    );
  }
  if (error.code === 'P2002') {
    return new DomainError('CONFLICT', 'El préstamo entra en conflicto con un registro existente.');
  }

  return null;
};

export class PrismaLoanRepository implements LoanRepository {
  constructor(private readonly database: PrismaClient) {}

  public async create(input: ICreateLoanDTO): Promise<Loan> {
    try {
      const loan = await this.database.loan.create({
        data: {
          roomId: input.roomId,
          instructorId: input.instructorId,
          guardaId: input.guardaId,
          numeroPc: input.numeroPc
        }
      });
      return mapLoan(loan);
    } catch (error) {
      throw toDomainError(error) ?? error;
    }
  }

  public async findAll(filters: LoanFilters = {}): Promise<Loan[]> {
    const loans = await this.database.loan.findMany({
      where: {
        ...(filters.roomId ? { roomId: filters.roomId } : {}),
        ...(filters.instructorId ? { instructorId: filters.instructorId } : {}),
        ...(filters.guardaId ? { guardaId: filters.guardaId } : {})
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }]
    });

    return loans.map(mapLoan);
  }

  public async findById(id: string): Promise<Loan | null> {
    const loan = await this.database.loan.findUnique({
      where: { id: BigInt(id) }
    });
    return loan ? mapLoan(loan) : null;
  }

  public async updateStatus(
    id: string,
    expectedStatus: LoanStatus,
    status: LoanStatus
  ): Promise<Loan | null> {
    const result = await this.database.loan.updateMany({
      where: {
        id: BigInt(id),
        estado: expectedStatus
      },
      data: {
        estado: status,
        acceptedAt: status === 'APROBADO_Y_FIRMADO' ? new Date() : null
      }
    });

    if (result.count === 0) {
      return null;
    }
    return this.findById(id);
  }

  public async isActiveInstructor(id: string): Promise<boolean> {
    const instructor = await this.database.user.findFirst({
      where: {
        id,
        rol: 'INSTRUCTOR',
        activo: true
      },
      select: { id: true }
    });
    return instructor !== null;
  }
}
