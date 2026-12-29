import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase/config'
import { expenseFromDoc } from './firestore'
import { roundMoney } from './invoices'
import type { IExpense, IExpenseInput } from '../types'

const COLLECTION = 'expenses'

/** Every expense, newest first. */
export const expensesQuery = () => query(collection(db, COLLECTION), orderBy('spentOn', 'desc'))

/** Every expense, newest first. Admin only: the rules refuse everyone else. */
export const loadExpenses = async (): Promise<IExpense[]> => {
    const snapshot = await getDocs(expensesQuery())
    return snapshot.docs.map(expenseFromDoc)
}

/** Adds the expense, or corrects it when `expenseId` is given. */
export const saveExpense = async (input: IExpenseInput, staffEmail: string, expenseId: string | null) => {
    const data = {
        title: input.title.trim(),
        project: input.project.trim(),
        category: input.category,
        amount: roundMoney(input.amount),
        currency: input.currency,
        spentOn: input.spentOn,
    }

    if (expenseId) {
        await updateDoc(doc(db, COLLECTION, expenseId), data)
        return
    }
    await addDoc(collection(db, COLLECTION), { ...data, createdBy: staffEmail, createdAt: serverTimestamp() })
}

export const deleteExpense = (expenseId: string) => deleteDoc(doc(db, COLLECTION, expenseId))
