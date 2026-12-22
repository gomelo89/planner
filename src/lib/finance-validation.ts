export type TransactionDirection = "income" | "expense";

export type BalanceTransaction = {
  direction: TransactionDirection;
  amount: number | string;
};

export function parseAmount(value: string) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(value.trim())) {
    return null;
  }

  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseMonth(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (year < 2000 || year > 2100 || monthNumber < 1 || monthNumber > 12) {
    return null;
  }

  const periodStart = `${match[1]}-${match[2]}-01`;
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    periodStart,
    periodEnd: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function calculateWalletBalance(
  openingBalance: number | string,
  transactions: BalanceTransaction[],
) {
  return (
    Number(openingBalance) +
    transactions.reduce((balance, transaction) => {
      const amount = Number(transaction.amount);
      return (
        balance +
        (transaction.direction === "income" ? amount : -amount)
      );
    }, 0)
  );
}

export function canCreateExpense(
  openingBalance: number | string,
  transactions: BalanceTransaction[],
  expenseAmount: number,
) {
  const available = calculateWalletBalance(openingBalance, transactions);
  return Number.isFinite(expenseAmount) &&
    expenseAmount > 0 &&
    expenseAmount <= available;
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function isValidPassword(password: string) {
  return password.length >= 12;
}

export function calculateAvailableProfit(
  regularIncome: number,
  regularExpenses: number,
  previousWithdrawals: number,
) {
  return regularIncome - regularExpenses - previousWithdrawals;
}
