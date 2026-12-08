from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('bookings', '0003_roombooking_amount_paid_roombooking_reference_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='roombooking',
            name='rate_type',
            field=models.CharField(
                choices=[
                    ('NIGHT', 'Full day (overnight)'),
                    ('HALF_DAY', 'Half day (4 hours)'),
                    ('SHORT_REST', 'Short rest'),
                ],
                default='NIGHT',
                max_length=20,
            ),
        ),
    ]
