import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiService } from 'src/app/core/api/api.service';

@Component({
  selector: 'vex-specialist-schedule-modal',
  templateUrl: './specialist-schedule-modal.component.html',
  styles: [`
    .schedule-table { display: grid; gap: 8px; overflow-x: auto; }
    .schedule-row { display: grid; grid-template-columns: minmax(90px, 1fr) 72px minmax(120px, 1fr) minmax(120px, 1fr); align-items: center; gap: 12px; min-width: 460px; }
    .schedule-header { font-weight: 600; }
  `]
})
export class SpecialistScheduleModalComponent implements OnInit {
  readonly weekdays = [
    { id: 1, name: 'Lunes' },
    { id: 2, name: 'Martes' },
    { id: 3, name: 'Miércoles' },
    { id: 4, name: 'Jueves' },
    { id: 5, name: 'Viernes' },
    { id: 6, name: 'Sábado' },
    { id: 7, name: 'Domingo' }
  ];

  selectedDoctorId: number = null;
  selectedDoctor: any = null;
  days: any[] = [];
  usesDefault = true;
  loading = false;
  saving = false;
  private loadRequestId = 0;

  constructor(
    private dialogRef: MatDialogRef<SpecialistScheduleModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private apiService: ApiService,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit() {
    this.selectedDoctorId = this.data.selectedDoctorId || null;
    if (this.selectedDoctorId) {
      this.loadSchedule(this.selectedDoctorId);
    }
  }

  loadSchedule(doctorId: number) {
    const requestId = ++this.loadRequestId;
    this.selectedDoctorId = Number(doctorId);
    this.selectedDoctor = (this.data.doctors || []).find(item => Number(item.id) === this.selectedDoctorId);
    if (!this.selectedDoctorId) {
      this.days = [];
      this.loading = false;
      return;
    }

    this.days = [];
    this.loading = true;
    const params = `remision_id: ${this.selectedDoctorId}`;
    const properties = 'remision_id, uses_default, days{weekday, is_working, start_time, end_time}';
    this.apiService.getSpecialistSchedule(params, properties).subscribe(
      (response: any) => {
        if (requestId !== this.loadRequestId) {
          return;
        }
        const schedule = response.data.specialistSchedule;
        this.days = schedule.days.map(day => ({
          ...day,
          start_time: day.start_time ? day.start_time.substring(0, 5) : '',
          end_time: day.end_time ? day.end_time.substring(0, 5) : ''
        }));
        this.usesDefault = schedule.uses_default;
        this.loading = false;
      },
      () => {
        if (requestId !== this.loadRequestId) {
          return;
        }
        this.loading = false;
        this.snackBar.open('No se pudo cargar el horario del especialista.', null, { duration: 4000 });
      }
    );
  }

  save() {
    if (!this.selectedDoctorId || this.days.length !== 7 || this.loading || this.saving) {
      return;
    }

    if (!this.usesDefault && this.days.some(day =>
      day.is_working && (!day.start_time || !day.end_time || day.start_time >= day.end_time))) {
      this.snackBar.open('Revisa las horas de los días activos.', null, { duration: 4000 });
      return;
    }

    const days = JSON.stringify(this.days);
    const params = `remision_id: ${this.selectedDoctorId}, use_default: ${this.usesDefault}, days: ${JSON.stringify(days)}`;
    const properties = 'remision_id, uses_default';
    this.saving = true;
    this.apiService.saveSpecialistSchedule(params, properties).subscribe(
      () => {
        this.saving = false;
        this.snackBar.open(
          this.usesDefault ? 'Se restauró el horario general.' : 'Horario del especialista guardado.',
          null,
          { duration: 4000 }
        );
        this.dialogRef.close(true);
      },
      error => {
        this.saving = false;
        const message = error && error.message ? String(error.message).replace(/^(Error:\s*)+/, '') : 'No se pudo guardar el horario.';
        this.snackBar.open(message, null, { duration: 5000 });
      }
    );
  }
}
