import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { CashBoxManager } from '../../manager/services';
import { CashBalanceModel, CashCurrentMonthModel, CashMovementModel } from '../../manager/contracts/cash-box';
import { CreateCashMovementApiRequest, UpdateCashMovementApiRequest } from '../contracts/cash-box';

@Controller('groups/:groupId/cash-box')
export class CashBoxController {
  constructor(private readonly cashBoxManager: CashBoxManager) {}

  @Get('balance')
  getBalance(@Param('groupId') groupId: string): Promise<CashBalanceModel> {
    return this.cashBoxManager.getBalance(groupId);
  }

  /** Null when the group has no active rueda or no month was generated yet. */
  @Get('current-month')
  getCurrentMonth(@Param('groupId') groupId: string): Promise<CashCurrentMonthModel | null> {
    return this.cashBoxManager.getCurrentMonth(groupId);
  }

  @Get('movements')
  getMovements(
    @Param('groupId') groupId: string,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ): Promise<CashMovementModel[]> {
    return this.cashBoxManager.getMovements(
      groupId,
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
    );
  }

  @Post('movements')
  createMovement(
    @Param('groupId') groupId: string,
    @Body() body: CreateCashMovementApiRequest,
  ): Promise<CashMovementModel> {
    return this.cashBoxManager.createMovement({
      groupId,
      movementType: body.type,
      sourceType: 'manual',
      category: body.category,
      amount: body.amount,
      month: body.month,
      year: body.year,
      description: body.description,
    });
  }

  @Delete('movements/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteMovement(@Param('id') id: string): Promise<void> {
    return this.cashBoxManager.deleteMovement(id);
  }

  @Put('movements/:id')
  updateMovement(
    @Param('id') id: string,
    @Body() body: UpdateCashMovementApiRequest,
  ): Promise<CashMovementModel> {
    return this.cashBoxManager.updateMovement(id, {
      movementType: body.type,
      category: body.category,
      amount: body.amount,
      month: body.month,
      year: body.year,
      description: body.description,
    });
  }
}
