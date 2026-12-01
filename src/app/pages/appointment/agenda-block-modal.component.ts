import { Component, Inject, OnInit } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import * as moment from 'moment';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiService } from 'src/app/core/api/api.service';

@Component({
  selector: 'vex-agenda-block-modal',
  templateUrl: './agenda-block-modal.component.html'
})
export class AgendaBlockModalComponent implements OnInit {
  sending = false;
  form = new FormGroup({
    remision_id: new FormControl('', [Validators.required]),
    date: new FormControl('', [Validators.required]),
    start_time: new FormControl('', [Validators.required]),
    end_time: new FormControl('', [Validators.required]),
    reason: new FormControl(''),
    all_day: new FormControl(false)
  });

  constructor(
    private dialogRef: MatDialogRef<AgendaBlockModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private apiService: ApiService,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit() {
    this.form.patchValue({
      remision_id: this.data.remisionId,
      date: moment(this.data.date, 'YYYY-MM-DD'),
      start_time: this.data.start_time,
      end_time: this.data.end_time,
      all_day: this.data.all_day
    });
    if (this.data.all_day) {
      this.setAllDay(true);
    }
  }

  setAllDay(enabled: boolean) {
    this.form.patchValue({
      start_time: enabled ? '00:00' : '08:00',
      end_time: enabled ? '23:59' : '08:30'
    });
    if (enabled) {
      this.form.controls.start_time.disable();
      this.form.controls.end_time.disable();
    } else {
      this.form.controls.start_time.enable();
      this.form.controls.end_time.enable();
    }
  }

  save() {
    const value = this.form.getRawValue();
    if (value.end_time <= value.start_time) {
      this.snackBar.open('La hora de fin debe ser posterior a la hora de inicio.', null, { duration: 4000 });
      return;
    }

    const date = moment(value.date).format('YYYY-MM-DD');
    const endTime = value.all_day ? '23:59:59' : value.end_time;
    const reason = value.reason ? `reason: ${JSON.stringify(value.reason)},` : '';
    const params = `remision_id: ${value.remision_id}, date: ${JSON.stringify(date)}, start_time: ${JSON.stringify(value.start_time)}, end_time: ${JSON.stringify(endTime)}, ${reason}`;

    this.sending = true;
    this.apiService.saveAgendaBlock(params, 'id, remision_id, date, start_time, end_time, reason').subscribe(
      () => {
        this.sending = false;
        this.snackBar.open('Horario bloqueado.', null, { duration: 4000 });
        this.dialogRef.close(true);
      },
      error => {
        this.sending = false;
        const message = error && error.message ? error.message : 'No se pudo bloquear el horario.';
        this.snackBar.open(message, null, { duration: 5000 });
      }
    );
  }
}
