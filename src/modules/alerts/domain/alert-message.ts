/**
 * @file Alert message value object.
 */

export const ALERT_SEVERITIES = [
  'info',
  'warning',
  'error',
  'critical',
] as const;

export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

export interface AlertMessageProps {
  severity: AlertSeverity;
  title: string;
  body: string;
  target?: string;
}

export class AlertMessage {
  public readonly severity: AlertSeverity;
  public readonly title: string;
  public readonly body: string;
  public readonly target?: string;

  public constructor(props: AlertMessageProps) {
    const title = props.title?.trim();
    const body = props.body?.trim();
    const target = props.target?.trim();

    if (!ALERT_SEVERITIES.includes(props.severity)) {
      throw new Error('Invalid alert severity');
    }
    if (!title) {
      throw new Error('Alert title is required');
    }
    if (!body) {
      throw new Error('Alert body is required');
    }

    this.severity = props.severity;
    this.title = title;
    this.body = body;
    this.target = target || undefined;
  }
}
