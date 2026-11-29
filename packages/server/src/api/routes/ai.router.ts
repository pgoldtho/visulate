import { Request, Response, Router } from 'express';
import {
  DocumentIntakeService,
  PaymentMatcherService,
  TransactionCopilotService,
  YardiIngestionService,
} from '../../ai';
import { ValidationError } from '../../errors';

export interface AiRouterDependencies {
  documentIntakeService: DocumentIntakeService;
  paymentMatcherService: PaymentMatcherService;
  transactionCopilotService: TransactionCopilotService;
  yardiIngestionService: YardiIngestionService;
}

export function createAiRouter(deps: AiRouterDependencies): Router {
  const router = Router();

  /**
   * POST /api/v1/ai/ocr-intake
   * Parses vendor invoice/bill OCR text or buffer and generates pre-populated draft AP bill.
   */
  router.post('/ocr-intake', async (req: Request, res: Response, next) => {
    try {
      const { text, buffer, mimeType, businessId } = req.body || {};
      if (!text && !buffer) {
        throw new ValidationError('Must provide text or document buffer for OCR intake.');
      }

      const parsed = await deps.documentIntakeService.parseDocument({
        text,
        buffer: buffer ? Buffer.from(buffer, 'base64') : undefined,
        mimeType,
      });

      const draft = await deps.documentIntakeService.matchAndDraftBill(parsed, { businessId });

      res.status(200).json({
        success: true,
        parsed,
        draft,
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/ai/payment-match
   * Matches raw bank statement / Zelle memo to active tenant and expected rent.
   */
  router.post('/payment-match', async (req: Request, res: Response, next) => {
    try {
      const { rawText, amount, date, sender, referenceNumber } = req.body || {};
      if (!rawText) {
        throw new ValidationError('Must provide rawText notification memo.');
      }

      const match = await deps.paymentMatcherService.matchPayment({
        rawText,
        amount,
        date,
        sender,
        referenceNumber,
      });

      res.status(200).json({
        success: true,
        match,
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/ai/payment-match/batch
   * Batch processes multiple bank statement notifications.
   */
  router.post('/payment-match/batch', async (req: Request, res: Response, next) => {
    try {
      const { notifications } = req.body || {};
      if (!Array.isArray(notifications)) {
        throw new ValidationError('Must provide an array of notifications.');
      }

      const matches = await deps.paymentMatcherService.batchMatch(notifications);

      res.status(200).json({
        success: true,
        count: matches.length,
        matches,
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/ai/chat-transaction
   * Natural language copilot prompt resolution (e.g. "Daryl Terrace paid their rent on the 23rd").
   */
  router.post('/chat-transaction', async (req: Request, res: Response, next) => {
    try {
      const { prompt, referenceDate, businessId } = req.body || {};
      if (!prompt) {
        throw new ValidationError('Must provide prompt string.');
      }

      const card = await deps.transactionCopilotService.parsePrompt({
        prompt,
        referenceDate,
        businessId,
      });

      res.status(200).json({
        success: true,
        card,
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/ai/chat-transaction/commit
   * Commits an interactive confirmed card into the database.
   */
  router.post('/chat-transaction/commit', async (req: Request, res: Response, next) => {
    try {
      const { card } = req.body || {};
      if (!card) {
        throw new ValidationError('Must provide confirmation card object.');
      }

      const result = await deps.transactionCopilotService.commitTransaction(card);

      res.status(result.success ? 200 : 400).json({
        success: result.success,
        result,
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/ai/yardi-ingest
   * Ingests Yardi 2026-2027 interim CSV export and synthesizes AR/payment/ledger records.
   */
  router.post('/yardi-ingest', async (req: Request, res: Response, next) => {
    try {
      const { csvContent, businessId } = req.body || {};
      if (!csvContent) {
        throw new ValidationError('Must provide csvContent string.');
      }

      const { summary, records } = await deps.yardiIngestionService.parseYardiCsv(csvContent, {
        businessId,
      });

      res.status(200).json({
        success: true,
        summary,
        recordsCount: records.length,
        records,
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /api/v1/ai/yardi-ingest/reconciliation-report
   * Generates deterministic Markdown reconciliation report from summary.
   */
  router.post('/yardi-ingest/reconciliation-report', async (req: Request, res: Response, next) => {
    try {
      const { summary } = req.body || {};
      if (!summary) {
        throw new ValidationError('Must provide ingestion summary.');
      }

      const report = deps.yardiIngestionService.generateReconciliationReport(summary);

      res.status(200).json({
        success: true,
        report,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
