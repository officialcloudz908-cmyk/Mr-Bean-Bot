import {
  SlashCommandBuilder,
  MessageFlags,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} from 'discord.js';

import { createCaptchaChallenge } from '../../services/captchaChallengeService.js';

export default {
  data: new SlashCommandBuilder()
    .setName('verify')
    .setDescription('Start server verification'),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({
        content: 'You can only verify yourself inside a server.',
        flags: MessageFlags.Ephemeral
      });
    }

    const { image } = await createCaptchaChallenge(
      interaction.guildId,
      interaction.user.id
    );

    const attachment = new AttachmentBuilder(image, {
      name: 'verification-captcha.png'
    });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('verify_type_code')
        .setLabel('Type in Code')
        .setStyle(ButtonStyle.Primary)
    );

    await interaction.reply({
      content: '🔐 **Verify Your Account**

Enter the 6 characters shown below to gain access.

⏳ Expires in 5 minutes. You have 3 attempts.',
      files: [attachment],
      components: [row],
      flags: MessageFlags.Ephemeral
    });
  }
};
